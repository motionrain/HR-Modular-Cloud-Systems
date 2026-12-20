import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { getDb } from '@/lib/db';
import { createCloudBackup } from '@/lib/backup';
import { parseZipBuffer } from '@/lib/zip';
import { decryptMailSecret, encryptMailSecret } from '@/lib/mail-crypto';
import { recordActivity } from '@/lib/activity';
import {
  SystemUpdateBackupMode,
  SystemUpdateCheckResult,
  SystemUpdateCommitItem,
  SystemUpdateRunState,
  SystemUpdateSettingsPublic,
  SystemUpdateSourceMode,
  UserRecord,
} from '@/types';

export const SYSTEM_UPDATER_DOC_ID = 'system_updater';
const LOCAL_STATE_FILE = '.hr-update-state.json';
const RESTART_MARKER_FILE = '.hr-restart-requested';
const ROLLBACK_DIR_NAME = '.hr-update-rollback';

/**
 * Dateien & Ordner, die beim Entpacken eines GitHub-Updates NIEMALS
 * ueberschrieben oder geloescht werden duerfen.
 */
export const DEFAULT_PROTECTED_PATHS: string[] = [
  '.env',
  '.env.local',
  '.env.production',
  '.env.production.local',
  '.env.development',
  '.env.development.local',
  'Caddyfile',
  'storage',
  'node_modules',
  '.next',
  '.git',
  LOCAL_STATE_FILE,
  RESTART_MARKER_FILE,
  ROLLBACK_DIR_NAME,
  'auto-deploy.sh',
  'cloud-monitor.sh',
  '.hr-deploy-failed-sha',
];

interface StoredUpdaterDoc {
  _id: 'system_updater';
  repoOwner?: string;
  repoName?: string;
  sourceMode?: SystemUpdateSourceMode;
  branch?: string;
  encryptedToken?: string | null;
  tokenHint?: string | null;
  dailyCheckEnabled?: boolean;
  dailyCheckTime?: string;
  autoInstallEnabled?: boolean;
  autoRestartAfterUpdate?: boolean;
  backupBeforeUpdate?: SystemUpdateBackupMode;
  extraProtectedPaths?: string[];
  installedSha?: string | null;
  installedTag?: string | null;
  installedVersion?: string | null;
  installedAt?: string | null;
  lastCheckAt?: string | null;
  lastScheduledDate?: string | null;
  lastCheckResult?: SystemUpdateCheckResult | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

interface LocalUpdateStateFile {
  installedSha: string | null;
  installedTag: string | null;
  installedVersion: string | null;
  installedAt: string | null;
}

declare global {
  // eslint-disable-next-line no-var
  var _hrUpdateRunState: SystemUpdateRunState | undefined;
  // eslint-disable-next-line no-var
  var _hrUpdaterSchedulerTimer: ReturnType<typeof setInterval> | undefined;
  // eslint-disable-next-line no-var
  var _hrUpdaterSchedulerTicking: boolean | undefined;
}

function getDefaultRunState(): SystemUpdateRunState {
  return {
    jobId: null,
    status: 'idle',
    stage: 'Bereit',
    progress: 0,
    startedAt: null,
    finishedAt: null,
    triggeredBy: null,
    isScheduled: false,
    targetRef: null,
    backupFilename: null,
    filesUpdated: 0,
    rolledBack: false,
    restartScheduled: false,
    error: null,
    logs: [],
  };
}

export function getUpdateRunState(): SystemUpdateRunState {
  if (!global._hrUpdateRunState) {
    global._hrUpdateRunState = getDefaultRunState();
  }
  return { ...global._hrUpdateRunState, logs: [...global._hrUpdateRunState.logs] };
}

function pushJobLog(line: string) {
  if (!global._hrUpdateRunState) {
    global._hrUpdateRunState = getDefaultRunState();
  }
  const stamp = new Date().toLocaleTimeString('de-DE', { hour12: false });
  global._hrUpdateRunState.logs.push(`[${stamp}] ${line}`);
  if (global._hrUpdateRunState.logs.length > 250) {
    global._hrUpdateRunState.logs = global._hrUpdateRunState.logs.slice(-250);
  }
}

export function getLocalPackageVersion(): { name: string; version: string } {
  try {
    const pkgPath = path.join(process.cwd(), 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { name?: string; version?: string };
    return {
      name: String(parsed.name || 'hr-modular-cloud'),
      version: String(parsed.version || '1.0.0'),
    };
  } catch {
    return { name: 'hr-modular-cloud', version: '1.0.0' };
  }
}

function readLocalStateFile(): LocalUpdateStateFile | null {
  try {
    const p = path.join(process.cwd(), LOCAL_STATE_FILE);
    if (!fs.existsSync(p)) return null;
    const raw = fs.readFileSync(p, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LocalUpdateStateFile>;
    return {
      installedSha: parsed.installedSha || null,
      installedTag: parsed.installedTag || null,
      installedVersion: parsed.installedVersion || null,
      installedAt: parsed.installedAt || null,
    };
  } catch {
    return null;
  }
}

async function writeLocalStateFile(state: LocalUpdateStateFile) {
  const p = path.join(process.cwd(), LOCAL_STATE_FILE);
  await fsp.writeFile(p, JSON.stringify(state, null, 2), 'utf-8');
}

export function isGitWorkingCopy(): boolean {
  return fs.existsSync(path.join(process.cwd(), '.git'));
}

function normalizeDailyTime(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return trimmed;
  return '03:30';
}

function sanitizeRepoSlug(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/[^a-zA-Z0-9._-]/g, '');
}

async function getStoredUpdaterDoc(): Promise<StoredUpdaterDoc | null> {
  const db = await getDb();
  const col = db.collection<StoredUpdaterDoc>('system_settings');
  return col.findOne({ _id: SYSTEM_UPDATER_DOC_ID });
}

export async function getSystemUpdateSettings(): Promise<{
  settings: SystemUpdateSettingsPublic;
  decryptedToken: string | null;
  lastCheckResult: SystemUpdateCheckResult | null;
}> {
  const doc = await getStoredUpdaterDoc();
  const localState = readLocalStateFile();
  const localPkg = getLocalPackageVersion();

  let decryptedToken: string | null = null;
  if (doc?.encryptedToken) {
    try {
      decryptedToken = decryptMailSecret(doc.encryptedToken);
    } catch {
      decryptedToken = null;
    }
  }

  const installedSha = doc?.installedSha || localState?.installedSha || null;
  const installedTag = doc?.installedTag || localState?.installedTag || null;
  const installedVersion = doc?.installedVersion || localState?.installedVersion || localPkg.version;
  const installedAt = doc?.installedAt || localState?.installedAt || null;

  const settings: SystemUpdateSettingsPublic = {
    repoOwner: doc?.repoOwner || '',
    repoName: doc?.repoName || '',
    sourceMode: doc?.sourceMode === 'release' ? 'release' : 'branch',
    branch: (doc?.branch || 'main').trim() || 'main',
    hasToken: Boolean(doc?.encryptedToken && decryptedToken),
    tokenHint: doc?.tokenHint || null,
    dailyCheckEnabled: Boolean(doc?.dailyCheckEnabled),
    dailyCheckTime: normalizeDailyTime(doc?.dailyCheckTime),
    autoInstallEnabled: Boolean(doc?.autoInstallEnabled),
    autoRestartAfterUpdate: doc?.autoRestartAfterUpdate !== false,
    backupBeforeUpdate:
      doc?.backupBeforeUpdate === 'full' || doc?.backupBeforeUpdate === 'none'
        ? doc.backupBeforeUpdate
        : 'db',
    extraProtectedPaths: Array.isArray(doc?.extraProtectedPaths)
      ? doc!.extraProtectedPaths.filter((x) => typeof x === 'string' && x.trim().length > 0)
      : [],
    installedSha,
    installedTag,
    installedVersion,
    installedAt,
    lastCheckAt: doc?.lastCheckAt || null,
    lastScheduledDate: doc?.lastScheduledDate || null,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || null,
  };

  return {
    settings,
    decryptedToken,
    lastCheckResult: doc?.lastCheckResult || null,
  };
}

export async function saveSystemUpdateSettings(
  input: {
    repoOwner: string;
    repoName: string;
    sourceMode: SystemUpdateSourceMode;
    branch: string;
    githubToken?: string;
    clearToken?: boolean;
    dailyCheckEnabled: boolean;
    dailyCheckTime: string;
    autoInstallEnabled: boolean;
    autoRestartAfterUpdate: boolean;
    backupBeforeUpdate: SystemUpdateBackupMode;
    extraProtectedPaths?: string[];
  },
  actorUsername: string
): Promise<SystemUpdateSettingsPublic> {
  const db = await getDb();
  const col = db.collection<StoredUpdaterDoc>('system_settings');
  const existing = await col.findOne({ _id: SYSTEM_UPDATER_DOC_ID });
  const now = new Date().toISOString();

  const repoOwner = sanitizeRepoSlug(input.repoOwner);
  const repoName = sanitizeRepoSlug(input.repoName);
  const branch = String(input.branch || 'main')
    .trim()
    .replace(/[^a-zA-Z0-9._/-]/g, '') || 'main';

  let encryptedToken = existing?.encryptedToken ?? null;
  let tokenHint = existing?.tokenHint ?? null;

  if (input.clearToken) {
    encryptedToken = null;
    tokenHint = null;
  } else if (typeof input.githubToken === 'string' && input.githubToken.trim().length > 0) {
    const cleanTok = input.githubToken.trim();
    encryptedToken = encryptMailSecret(cleanTok);
    tokenHint =
      cleanTok.length >= 10
        ? `${cleanTok.slice(0, 4)}…${cleanTok.slice(-4)}`
        : '••••••';
  }

  const extraProtectedPaths = Array.isArray(input.extraProtectedPaths)
    ? Array.from(
        new Set(
          input.extraProtectedPaths
            .map((p) => p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim())
            .filter((p) => p.length > 0 && !p.includes('..'))
        )
      ).slice(0, 30)
    : existing?.extraProtectedPaths || [];

  const updateFields: Partial<StoredUpdaterDoc> = {
    repoOwner,
    repoName,
    sourceMode: input.sourceMode === 'release' ? 'release' : 'branch',
    branch,
    encryptedToken,
    tokenHint,
    dailyCheckEnabled: Boolean(input.dailyCheckEnabled),
    dailyCheckTime: normalizeDailyTime(input.dailyCheckTime),
    autoInstallEnabled: Boolean(input.dailyCheckEnabled && input.autoInstallEnabled),
    autoRestartAfterUpdate: Boolean(input.autoRestartAfterUpdate),
    backupBeforeUpdate:
      input.backupBeforeUpdate === 'full' || input.backupBeforeUpdate === 'none'
        ? input.backupBeforeUpdate
        : 'db',
    extraProtectedPaths,
    updatedAt: now,
    updatedBy: actorUsername,
  };

  await col.updateOne(
    { _id: SYSTEM_UPDATER_DOC_ID },
    { $set: updateFields },
    { upsert: true }
  );

  ensureUpdateSchedulerStarted();
  const fresh = await getSystemUpdateSettings();
  return fresh.settings;
}

function buildGitHubHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'HR-Modular-Cloud-Updater/37',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchRemotePackageVersion(
  owner: string,
  repo: string,
  ref: string,
  token: string | null
): Promise<string | null> {
  try {
    const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/package.json?ref=${encodeURIComponent(ref)}`;
    const res = await fetch(url, {
      headers: buildGitHubHeaders(token),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { content?: string; encoding?: string };
    if (!json.content) return null;
    const raw = Buffer.from(json.content.replace(/\s+/g, ''), 'base64').toString('utf-8');
    const pkg = JSON.parse(raw) as { version?: string };
    return pkg.version ? String(pkg.version) : null;
  } catch {
    return null;
  }
}

/**
 * Prueft ueber die GitHub-API, ob auf dem konfigurierten Branch oder unter GitHub Releases
 * eine neuere Version vorliegt.
 */
export async function checkForGitHubUpdates(
  trigger: 'manual' | 'scheduled'
): Promise<SystemUpdateCheckResult> {
  const { settings, decryptedToken } = await getSystemUpdateSettings();
  const localPkg = getLocalPackageVersion();
  const checkedAt = new Date().toISOString();

  if (!settings.repoOwner || !settings.repoName) {
    return {
      checkedAt,
      trigger,
      status: 'error',
      updateAvailable: false,
      localVersion: localPkg.version,
      installedSha: settings.installedSha,
      installedTag: settings.installedTag,
      remoteVersion: null,
      remoteSha: null,
      remoteTag: null,
      remotePublishedAt: null,
      remoteHtmlUrl: null,
      releaseTitle: null,
      releaseNotes: null,
      commits: [],
      errorMessage: 'Bitte zuerst GitHub-Benutzername (Owner) und Repository-Name speichern.',
    };
  }

  const headers = buildGitHubHeaders(decryptedToken);
  const baseRepoApi = `https://api.github.com/repos/${encodeURIComponent(settings.repoOwner)}/${encodeURIComponent(settings.repoName)}`;

  let result: SystemUpdateCheckResult;
  try {
    if (settings.sourceMode === 'release') {
      const relRes = await fetch(`${baseRepoApi}/releases/latest`, { headers, cache: 'no-store' });
      if (!relRes.ok) {
        const errHint =
          relRes.status === 404
            ? 'Kein GitHub-Release gefunden (oder privates Repo ohne gueltigen Token). Falls du keine Releases nutzt, stelle auf „Branch“ um.'
            : relRes.status === 401 || relRes.status === 403
            ? `GitHub-Zugriff verweigert (HTTP ${relRes.status}). Bitte Token/Rate-Limit pruefen.`
            : `GitHub-API Fehler (HTTP ${relRes.status}).`;
        throw new Error(errHint);
      }

      const rel = (await relRes.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        published_at?: string;
        html_url?: string;
        target_commitish?: string;
      };

      const remoteTag = String(rel.tag_name || '').trim();
      const remoteVersion =
        (await fetchRemotePackageVersion(settings.repoOwner, settings.repoName, remoteTag, decryptedToken)) ||
        remoteTag.replace(/^v/i, '');

      // Optional Commit-SHA des Tags ermitteln
      let remoteSha: string | null = null;
      try {
        const cRes = await fetch(`${baseRepoApi}/commits/${encodeURIComponent(remoteTag)}`, {
          headers,
          cache: 'no-store',
        });
        if (cRes.ok) {
          const cJson = (await cRes.json()) as { sha?: string };
          remoteSha = cJson.sha || null;
        }
      } catch {
        // optional
      }

      const hasLocalBaseline = Boolean(settings.installedTag || settings.installedSha);
      const isSameTag = Boolean(settings.installedTag && settings.installedTag === remoteTag);
      const isSameSha = Boolean(settings.installedSha && remoteSha && settings.installedSha === remoteSha);
      const updateAvailable = !isSameTag && !isSameSha;

      result = {
        checkedAt,
        trigger,
        status: !updateAvailable ? 'up_to_date' : hasLocalBaseline ? 'update_available' : 'first_sync',
        updateAvailable,
        localVersion: localPkg.version,
        installedSha: settings.installedSha,
        installedTag: settings.installedTag,
        remoteVersion,
        remoteSha,
        remoteTag,
        remotePublishedAt: rel.published_at || null,
        remoteHtmlUrl: rel.html_url || `https://github.com/${settings.repoOwner}/${settings.repoName}/releases`,
        releaseTitle: rel.name || remoteTag,
        releaseNotes: (rel.body || '').slice(0, 4000) || null,
        commits: [],
        errorMessage: null,
      };
    } else {
      // Branch-Modus
      const headRes = await fetch(
        `${baseRepoApi}/commits/${encodeURIComponent(settings.branch)}`,
        { headers, cache: 'no-store' }
      );
      if (!headRes.ok) {
        const errHint =
          headRes.status === 404
            ? `Repository „${settings.repoOwner}/${settings.repoName}“ oder Branch „${settings.branch}“ nicht gefunden (bei privatem Repo Token hinterlegen).`
            : headRes.status === 401 || headRes.status === 403
            ? `GitHub-Zugriff verweigert (HTTP ${headRes.status}). Bitte Token pruefen.`
            : `GitHub-API Fehler (HTTP ${headRes.status}).`;
        throw new Error(errHint);
      }

      const head = (await headRes.json()) as {
        sha?: string;
        html_url?: string;
        commit?: {
          message?: string;
          author?: { name?: string; date?: string };
        };
      };

      const remoteSha = String(head.sha || '').trim();
      const [remoteVersion, commitsRes] = await Promise.all([
        fetchRemotePackageVersion(settings.repoOwner, settings.repoName, remoteSha || settings.branch, decryptedToken),
        fetch(
          `${baseRepoApi}/commits?sha=${encodeURIComponent(settings.branch)}&per_page=8`,
          { headers, cache: 'no-store' }
        ).catch(() => null),
      ]);

      const commits: SystemUpdateCommitItem[] = [];
      if (commitsRes && commitsRes.ok) {
        const list = (await commitsRes.json()) as Array<{
          sha?: string;
          html_url?: string;
          commit?: {
            message?: string;
            author?: { name?: string; date?: string };
          };
        }>;
        for (const item of list) {
          if (!item.sha) continue;
          commits.push({
            sha: item.sha,
            shortSha: item.sha.slice(0, 7),
            message: String(item.commit?.message || '').split('\n')[0].slice(0, 140),
            author: String(item.commit?.author?.name || 'GitHub'),
            date: String(item.commit?.author?.date || checkedAt),
            url: item.html_url,
          });
        }
      }

      const hasLocalBaseline = Boolean(settings.installedSha);
      const isSameSha = Boolean(settings.installedSha && settings.installedSha === remoteSha);
      const updateAvailable = !isSameSha;

      result = {
        checkedAt,
        trigger,
        status: !updateAvailable ? 'up_to_date' : hasLocalBaseline ? 'update_available' : 'first_sync',
        updateAvailable,
        localVersion: localPkg.version,
        installedSha: settings.installedSha,
        installedTag: settings.installedTag,
        remoteVersion,
        remoteSha,
        remoteTag: null,
        remotePublishedAt: head.commit?.author?.date || null,
        remoteHtmlUrl: head.html_url || `https://github.com/${settings.repoOwner}/${settings.repoName}`,
        releaseTitle: commits[0]?.message || `Branch ${settings.branch}`,
        releaseNotes: null,
        commits,
        errorMessage: null,
      };
    }
  } catch (err) {
    result = {
      checkedAt,
      trigger,
      status: 'error',
      updateAvailable: false,
      localVersion: localPkg.version,
      installedSha: settings.installedSha,
      installedTag: settings.installedTag,
      remoteVersion: null,
      remoteSha: null,
      remoteTag: null,
      remotePublishedAt: null,
      remoteHtmlUrl: null,
      releaseTitle: null,
      releaseNotes: null,
      commits: [],
      errorMessage: err instanceof Error ? err.message : 'GitHub-Updatepruefung fehlgeschlagen.',
    };
  }

  const db = await getDb();
  const col = db.collection<StoredUpdaterDoc>('system_settings');
  await col.updateOne(
    { _id: SYSTEM_UPDATER_DOC_ID },
    {
      $set: {
        lastCheckAt: checkedAt,
        lastCheckResult: result,
      },
    },
    { upsert: true }
  );

  return result;
}

/**
 * Markiert den aktuell lokal entpackten Ordner als identisch mit dem aktuellen GitHub-Stand
 * (praktisch beim allerersten Einrichten, wenn lokal bereits der neueste Stand laeuft).
 */
export async function markCurrentStateAsSynced(
  actorUsername: string
): Promise<SystemUpdateCheckResult> {
  const check = await checkForGitHubUpdates('manual');
  if (check.status === 'error' || (!check.remoteSha && !check.remoteTag)) {
    return check;
  }

  const now = new Date().toISOString();
  const localPkg = getLocalPackageVersion();
  const state: LocalUpdateStateFile = {
    installedSha: check.remoteSha,
    installedTag: check.remoteTag,
    installedVersion: check.remoteVersion || localPkg.version,
    installedAt: now,
  };

  await writeLocalStateFile(state);

  const syncedResult: SystemUpdateCheckResult = {
    ...check,
    status: 'up_to_date',
    updateAvailable: false,
    installedSha: state.installedSha,
    installedTag: state.installedTag,
  };

  const db = await getDb();
  const col = db.collection<StoredUpdaterDoc>('system_settings');
  await col.updateOne(
    { _id: SYSTEM_UPDATER_DOC_ID },
    {
      $set: {
        installedSha: state.installedSha,
        installedTag: state.installedTag,
        installedVersion: state.installedVersion,
        installedAt: now,
        lastCheckAt: now,
        lastCheckResult: syncedResult,
        updatedAt: now,
        updatedBy: actorUsername,
      },
    },
    { upsert: true }
  );

  return syncedResult;
}

function isProtectedRelativePath(relPath: string, extraProtected: string[]): boolean {
  const norm = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return true;
  const allProtected = [...DEFAULT_PROTECTED_PATHS, ...extraProtected];
  for (const prot of allProtected) {
    const cleanProt = prot.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!cleanProt) continue;
    if (norm === cleanProt || norm.startsWith(`${cleanProt}/`)) {
      return true;
    }
  }
  return false;
}

function hashFileIfExists(filePath: string): string {
  try {
    if (!fs.existsSync(filePath)) return '';
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch {
    return '';
  }
}

interface ShellCommandOptions {
  env?: Record<string, string>;
  unsetEnv?: string[];
}

function getMissingBuildDevDeps(projectRoot: string): string[] {
  try {
    const pkgPath = path.join(projectRoot, 'package.json');
    if (!fs.existsSync(pkgPath)) return [];
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
      devDependencies?: Record<string, string>;
    };
    const devDeps = pkg.devDependencies || {};
    const requiredForBuild = [
      'typescript',
      'tailwindcss',
      'postcss',
      'autoprefixer',
      '@types/node',
      '@types/react',
    ].filter((dep) => Boolean(devDeps[dep]));

    const missing: string[] = [];
    for (const dep of requiredForBuild) {
      const depDir = path.join(projectRoot, 'node_modules', ...dep.split('/'));
      if (!fs.existsSync(depDir)) {
        missing.push(dep);
      }
    }
    return missing;
  } catch {
    return [];
  }
}

function runShellCommand(
  command: string,
  args: string[],
  cwd: string,
  onOutputLine: (line: string) => void,
  options?: ShellCommandOptions
): Promise<{ code: number }> {
  return new Promise((resolve, reject) => {
    const isWin = process.platform === 'win32';
    const bin = isWin ? 'cmd.exe' : command;
    const finalArgs = isWin ? ['/d', '/s', '/c', [command, ...args].join(' ')] : args;

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      CI: 'true',
      NEXT_TELEMETRY_DISABLED: '1',
      ...(options?.env || {}),
    };

    if (options?.unsetEnv && options.unsetEnv.length > 0) {
      const unsetLower = new Set(options.unsetEnv.map((k) => k.toLowerCase()));
      for (const key of Object.keys(childEnv)) {
        if (unsetLower.has(key.toLowerCase())) {
          delete childEnv[key];
        }
      }
    }

    const child = spawn(bin, finalArgs, {
      cwd,
      env: childEnv,
      windowsHide: true,
    });

    let buffer = '';
    const flushLines = (chunk: Buffer) => {
      buffer += chunk.toString('utf-8');
      const parts = buffer.split(/\r?\n/);
      buffer = parts.pop() || '';
      for (const raw of parts) {
        const clean = raw.replace(/\x1b\[[0-9;]*m/g, '').trim();
        if (clean) onOutputLine(clean.slice(0, 220));
      }
    };

    child.stdout.on('data', flushLines);
    child.stderr.on('data', flushLines);
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (buffer.trim()) {
        onOutputLine(buffer.replace(/\x1b\[[0-9;]*m/g, '').trim().slice(0, 220));
      }
      resolve({ code: code ?? 1 });
    });
  });
}

async function restoreFromRollback(
  projectRoot: string,
  rollbackFilesDir: string,
  overwrittenFiles: string[],
  newlyCreatedFiles: string[],
  nextBackupDir?: string | null
) {
  for (const rel of newlyCreatedFiles) {
    try {
      await fsp.unlink(path.join(projectRoot, rel));
    } catch {
      // ignorieren
    }
  }
  for (const rel of overwrittenFiles) {
    try {
      const backupFile = path.join(rollbackFilesDir, rel);
      const targetFile = path.join(projectRoot, rel);
      if (fs.existsSync(backupFile)) {
        await fsp.mkdir(path.dirname(targetFile), { recursive: true });
        await fsp.copyFile(backupFile, targetFile);
      }
    } catch {
      // ignorieren
    }
  }
  if (nextBackupDir && fs.existsSync(nextBackupDir)) {
    const nextDir = path.join(projectRoot, '.next');
    await fsp.rm(nextDir, { recursive: true, force: true }).catch(() => {});
    await fsp.cp(nextBackupDir, nextDir, { recursive: true, force: true });
  }
}

/**
 * Startet das GitHub-Update asynchron im Hintergrund (fuer entpackte Ordner ohne Git).
 * Liefert sofort den laufenden Job-Status zurueck, damit die UI den Fortschritt live abrufen kann.
 */
export async function startSystemUpdateJob(options: {
  actor?: Pick<UserRecord, '_id' | 'username' | 'role' | 'profile'> | null;
  triggeredBy: string;
  isScheduled: boolean;
  forceInstall?: boolean;
}): Promise<{ started: boolean; reason?: string; runState: SystemUpdateRunState }> {
  const current = getUpdateRunState();
  if (current.status === 'running' || current.status === 'restarting') {
    return {
      started: false,
      reason: 'Es laeuft bereits ein System-Update im Hintergrund.',
      runState: current,
    };
  }

  const { settings, decryptedToken } = await getSystemUpdateSettings();
  if (!settings.repoOwner || !settings.repoName) {
    return {
      started: false,
      reason: 'GitHub-Repository ist noch nicht konfiguriert.',
      runState: current,
    };
  }

  const jobId = crypto.randomUUID().slice(0, 8);
  global._hrUpdateRunState = {
    jobId,
    status: 'running',
    stage: 'Pruefe GitHub-Stand...',
    progress: 5,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    triggeredBy: options.triggeredBy,
    isScheduled: options.isScheduled,
    targetRef: settings.sourceMode === 'release' ? 'latest-release' : settings.branch,
    backupFilename: null,
    filesUpdated: 0,
    rolledBack: false,
    restartScheduled: false,
    error: null,
    logs: [],
  };

  pushJobLog(
    `Starte GitHub-Update (${settings.repoOwner}/${settings.repoName}, Modus: ${settings.sourceMode === 'release' ? 'Release' : `Branch ${settings.branch}`})...`
  );

  // Asynchron im Hintergrund ausfuehren
  void executeSystemUpdatePipeline({
    settings,
    decryptedToken,
    actor: options.actor || null,
    triggeredBy: options.triggeredBy,
    isScheduled: options.isScheduled,
    forceInstall: Boolean(options.forceInstall),
  });

  return { started: true, runState: getUpdateRunState() };
}

async function executeSystemUpdatePipeline(ctx: {
  settings: SystemUpdateSettingsPublic;
  decryptedToken: string | null;
  actor: Pick<UserRecord, '_id' | 'username' | 'role' | 'profile'> | null;
  triggeredBy: string;
  isScheduled: boolean;
  forceInstall: boolean;
}) {
  const projectRoot = process.cwd();
  const rollbackDir = path.join(projectRoot, ROLLBACK_DIR_NAME);
  const rollbackFilesDir = path.join(rollbackDir, 'files');
  const nextBackupDir = path.join(rollbackDir, 'next-backup');
  const overwrittenFiles: string[] = [];
  const newlyCreatedFiles: string[] = [];
  let extractionStarted = false;
  let buildStarted = false;
  let nextBackupCreated = false;

  const setStage = (stage: string, progress: number) => {
    if (global._hrUpdateRunState) {
      global._hrUpdateRunState.stage = stage;
      global._hrUpdateRunState.progress = progress;
    }
  };

  const logActivitySafe = async (
    action: 'system_update_installed' | 'system_update_failed',
    details: string
  ) => {
    const actor = ctx.actor || {
      _id: 'system_updater',
      username: 'system',
      role: 'admin' as const,
      profile: {
        displayName: 'Auto-Updater',
        email: '',
        phone: '',
        bio: '',
        website: '',
        location: '',
        avatarUrl: null,
        status: 'online' as const,
        statusMessage: '',
        theme: 'dark' as const,
        language: 'de' as const,
      },
    };
    await recordActivity({ action, actor, details });
  };

  try {
    // 1. Aktuellen GitHub-Stand abfragen
    setStage('Pruefe GitHub-Repository...', 10);
    const check = await checkForGitHubUpdates(ctx.isScheduled ? 'scheduled' : 'manual');
    if (check.status === 'error') {
      throw new Error(check.errorMessage || 'GitHub-Pruefung fehlgeschlagen.');
    }

    if (!check.updateAvailable && !ctx.forceInstall) {
      pushJobLog('Die Cloud ist bereits auf dem neuesten GitHub-Stand.');
      if (global._hrUpdateRunState) {
        global._hrUpdateRunState.status = 'succeeded';
        global._hrUpdateRunState.stage = 'Bereits aktuell';
        global._hrUpdateRunState.progress = 100;
        global._hrUpdateRunState.finishedAt = new Date().toISOString();
      }
      return;
    }

    const targetRef =
      ctx.settings.sourceMode === 'release'
        ? check.remoteTag || ctx.settings.branch
        : check.remoteSha || ctx.settings.branch;

    if (global._hrUpdateRunState) {
      global._hrUpdateRunState.targetRef =
        check.remoteTag || (check.remoteSha ? check.remoteSha.slice(0, 7) : targetRef);
    }

    // 2. Sicherheits-Backup vor dem Update
    if (ctx.settings.backupBeforeUpdate !== 'none') {
      const includeStorage = ctx.settings.backupBeforeUpdate === 'full';
      setStage(
        includeStorage
          ? 'Erstelle Vollbackup (DB + Dateien)...'
          : 'Erstelle Datenbank-Sicherheitsbackup...',
        20
      );
      pushJobLog(
        `Erstelle Pre-Update Backup (${includeStorage ? 'Vollbackup inkl. Dateien' : 'Datenbank'})...`
      );
      const bk = await createCloudBackup({
        createdBy: ctx.triggeredBy,
        reason: 'pre_restore',
        includeStorage,
        note: `Auto-Backup vor GitHub-Update auf ${check.remoteTag || check.remoteSha?.slice(0, 7) || targetRef}`,
      });
      if (global._hrUpdateRunState) {
        global._hrUpdateRunState.backupFilename = bk.filename;
      }
      pushJobLog(`Backup erstellt: ${bk.filename}`);
    } else {
      pushJobLog('Pre-Update Backup laut Einstellung uebersprungen.');
    }

    // 3. GitHub-ZIP herunterladen
    setStage('Lade Update-Archiv von GitHub...', 35);
    const zipUrl = `https://api.github.com/repos/${encodeURIComponent(ctx.settings.repoOwner)}/${encodeURIComponent(ctx.settings.repoName)}/zipball/${encodeURIComponent(targetRef)}`;
    pushJobLog(`Lade ZIP-Archiv fuer ${check.remoteTag || check.remoteSha?.slice(0, 7) || targetRef}...`);

    const zipRes = await fetch(zipUrl, {
      headers: buildGitHubHeaders(ctx.decryptedToken),
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!zipRes.ok) {
      throw new Error(`GitHub-Download fehlgeschlagen (HTTP ${zipRes.status}).`);
    }

    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    pushJobLog(`Archiv geladen (${(zipBuf.length / (1024 * 1024)).toFixed(2)} MB). Verifiziere ZIP...`);

    // 4. ZIP pruefen und Projekt-Wurzel im Archiv finden
    setStage('Pruefe & entpacke Projektdateien...', 48);
    const entries = parseZipBuffer(zipBuf);

    let projectPrefix = '';
    for (const [entryName, entry] of entries.entries()) {
      if (entry.isDirectory) continue;
      if (entryName === 'package.json' || entryName.endsWith('/package.json')) {
        const candidatePrefix = entryName.slice(0, entryName.length - 'package.json'.length);
        // Bevorzuge ein Root-Verzeichnis, das auch einen src/-Ordner enthaelt
        const hasSrc = Array.from(entries.keys()).some((k) =>
          k.startsWith(`${candidatePrefix}src/`)
        );
        if (hasSrc) {
          if (!projectPrefix || candidatePrefix.length < projectPrefix.length) {
            projectPrefix = candidatePrefix;
          }
        }
      }
    }

    if (!entries.has(`${projectPrefix}package.json`)) {
      throw new Error(
        'Im heruntergeladenen GitHub-Archiv wurde kein gueltiges Next.js-Projekt (package.json + src/) gefunden.'
      );
    }
    pushJobLog(`Projekt-Wurzel im Archiv erkannt: ${projectPrefix || '(Root)'}`);

    // 5. Rollback-Ordner vorbereiten & Paket-Hashes vor dem Entpacken merken
    const pkgHashBefore = hashFileIfExists(path.join(projectRoot, 'package.json'));
    const lockHashBefore = hashFileIfExists(path.join(projectRoot, 'package-lock.json'));

    await fsp.rm(rollbackDir, { recursive: true, force: true });
    await fsp.mkdir(rollbackFilesDir, { recursive: true });
    extractionStarted = true;

    let filesUpdated = 0;
    let filesSkipped = 0;

    for (const [entryName, entry] of entries.entries()) {
      if (entry.isDirectory) continue;
      if (projectPrefix && !entryName.startsWith(projectPrefix)) continue;

      const relPath = entryName.slice(projectPrefix.length);
      if (!relPath || relPath.startsWith('pax_global_header')) continue;

      if (isProtectedRelativePath(relPath, ctx.settings.extraProtectedPaths)) {
        filesSkipped += 1;
        continue;
      }

      const destPath = path.resolve(projectRoot, relPath);
      if (!destPath.startsWith(projectRoot + path.sep)) {
        throw new Error(`Unsicherer Zielpfad blockiert: ${relPath}`);
      }

      // Vorhandene Datei fuer automatisches Rollback sichern
      if (fs.existsSync(destPath)) {
        const rbPath = path.join(rollbackFilesDir, relPath);
        await fsp.mkdir(path.dirname(rbPath), { recursive: true });
        await fsp.copyFile(destPath, rbPath);
        overwrittenFiles.push(relPath);
      } else {
        newlyCreatedFiles.push(relPath);
      }

      await fsp.mkdir(path.dirname(destPath), { recursive: true });
      await fsp.writeFile(destPath, entry.data);
      filesUpdated += 1;
    }

    if (global._hrUpdateRunState) {
      global._hrUpdateRunState.filesUpdated = filesUpdated;
    }
    pushJobLog(
      `${filesUpdated} Dateien aktualisiert (${filesSkipped} geschuetzte Konfigurations-/Speicherdateien uebersprungen).`
    );

    // 6. Pruefen ob npm install noetig ist (auch wenn devDependencies z. B. durch NODE_ENV=production fehlen)
    const pkgHashAfter = hashFileIfExists(path.join(projectRoot, 'package.json'));
    const lockHashAfter = hashFileIfExists(path.join(projectRoot, 'package-lock.json'));
    const depsChanged = pkgHashBefore !== pkgHashAfter || lockHashBefore !== lockHashAfter;
    const missingDevDeps = getMissingBuildDevDeps(projectRoot);

    if (depsChanged || missingDevDeps.length > 0) {
      setStage('Installiere Abhaengigkeiten inkl. Build-Tools (npm install)...', 65);
      pushJobLog(
        depsChanged
          ? 'package.json / package-lock.json geaendert -> fuehre npm install --include=dev aus...'
          : `Fehlende Build-Pakete erkannt (${missingDevDeps.join(', ')}) -> stelle sie mit npm install --include=dev wieder her...`
      );
      const installRes = await runShellCommand(
        'npm',
        ['install', '--include=dev', '--no-audit', '--no-fund'],
        projectRoot,
        (line) => pushJobLog(line),
        {
          // Verhindert, dass ein produktiver systemd-Dienst (NODE_ENV=production) devDependencies wie typescript/tailwindcss loescht
          unsetEnv: [
            'NODE_ENV',
            'NPM_CONFIG_PRODUCTION',
            'npm_config_production',
            'NPM_CONFIG_OMIT',
            'npm_config_omit',
          ],
        }
      );
      if (installRes.code !== 0) {
        throw new Error(`npm install fehlgeschlagen (Exit-Code ${installRes.code}).`);
      }
      pushJobLog('npm install (--include=dev) erfolgreich abgeschlossen.');
    } else {
      pushJobLog('Keine Paket-Aenderungen und alle Build-Pakete vorhanden -> npm install uebersprungen.');
    }

    // 7. Bestehendes .next fuer Rollback sichern & Produktions-Build (npm run build) ausfuehren
    const nextDir = path.join(projectRoot, '.next');
    if (fs.existsSync(path.join(nextDir, 'BUILD_ID'))) {
      setStage('Sichere aktives .next-Build fuer Rollback...', 75);
      pushJobLog('Sichere aktuelles .next-Verzeichnis fuer den Fehlerfall...');
      await fsp.rm(nextBackupDir, { recursive: true, force: true });
      await fsp.cp(nextDir, nextBackupDir, { recursive: true, force: true });
      nextBackupCreated = true;
    }

    setStage('Erstelle Next.js Produktions-Build (npm run build)...', 80);
    pushJobLog('Starte npm run build...');
    buildStarted = true;
    const buildRes = await runShellCommand(
      'npm',
      ['run', 'build'],
      projectRoot,
      (line) => pushJobLog(line),
      { env: { NODE_ENV: 'production' } }
    );
    if (buildRes.code !== 0) {
      throw new Error(`npm run build fehlgeschlagen (Exit-Code ${buildRes.code}).`);
    }
    if (!fs.existsSync(path.join(nextDir, 'BUILD_ID'))) {
      throw new Error('npm run build abgeschlossen, aber .next/BUILD_ID fehlt.');
    }
    pushJobLog('Produktions-Build erfolgreich erstellt!');

    // 8. Rollback-Ordner aufraeumen & neuen Versionsstand speichern
    setStage('Speichere neuen Versionsstand...', 94);
    await fsp.rm(rollbackDir, { recursive: true, force: true });

    const now = new Date().toISOString();
    const newPkg = getLocalPackageVersion();
    const newState: LocalUpdateStateFile = {
      installedSha: check.remoteSha || ctx.settings.installedSha,
      installedTag: check.remoteTag || ctx.settings.installedTag,
      installedVersion: newPkg.version,
      installedAt: now,
    };
    await writeLocalStateFile(newState);

    const updatedCheck: SystemUpdateCheckResult = {
      ...check,
      checkedAt: now,
      status: 'up_to_date',
      updateAvailable: false,
      localVersion: newPkg.version,
      installedSha: newState.installedSha,
      installedTag: newState.installedTag,
    };

    const db = await getDb();
    const col = db.collection<StoredUpdaterDoc>('system_settings');
    await col.updateOne(
      { _id: SYSTEM_UPDATER_DOC_ID },
      {
        $set: {
          installedSha: newState.installedSha,
          installedTag: newState.installedTag,
          installedVersion: newState.installedVersion,
          installedAt: now,
          lastCheckAt: now,
          lastCheckResult: updatedCheck,
        },
      },
      { upsert: true }
    );

    const refLabel =
      newState.installedTag ||
      (newState.installedSha ? newState.installedSha.slice(0, 7) : newPkg.version);
    await logActivitySafe(
      'system_update_installed',
      `GitHub-Update erfolgreich installiert (${ctx.settings.repoOwner}/${ctx.settings.repoName} @ ${refLabel}, v${newPkg.version}, ${filesUpdated} Dateien).`
    );

    // 9. Neustart-Marker schreiben & optional automatischen Prozess-Neustart ausloesen
    await fsp.writeFile(
      path.join(projectRoot, RESTART_MARKER_FILE),
      JSON.stringify({ requestedAt: now, version: newPkg.version, ref: refLabel }, null, 2),
      'utf-8'
    );

    if (ctx.settings.autoRestartAfterUpdate) {
      pushJobLog('Update abgeschlossen! Cloud startet in 3 Sekunden automatisch neu...');
      if (global._hrUpdateRunState) {
        global._hrUpdateRunState.status = 'restarting';
        global._hrUpdateRunState.stage = 'Cloud startet mit neuer Version neu...';
        global._hrUpdateRunState.progress = 100;
        global._hrUpdateRunState.finishedAt = now;
        global._hrUpdateRunState.restartScheduled = true;
      }
      setTimeout(() => {
        // Exit-Code 42 signalisiert start-cloud-auto-update.bat (Windows) & systemd (Linux) den geplanten Neustart
        process.exit(42);
      }, 3000);
    } else {
      pushJobLog(
        'Update abgeschlossen! Bitte starte die HR Modular Cloud neu, um die neue Version zu aktivieren.'
      );
      if (global._hrUpdateRunState) {
        global._hrUpdateRunState.status = 'succeeded';
        global._hrUpdateRunState.stage = 'Erfolgreich installiert (Neustart erforderlich)';
        global._hrUpdateRunState.progress = 100;
        global._hrUpdateRunState.finishedAt = now;
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unbekannter Fehler beim System-Update.';
    pushJobLog(`FEHLER: ${errMsg}`);

    let rolledBack = false;
    if (
      extractionStarted &&
      (overwrittenFiles.length > 0 || newlyCreatedFiles.length > 0 || (buildStarted && nextBackupCreated))
    ) {
      pushJobLog('Starte automatisches Rollback auf den vorherigen funktionierenden Stand...');
      try {
        await restoreFromRollback(
          projectRoot,
          rollbackFilesDir,
          overwrittenFiles,
          newlyCreatedFiles,
          buildStarted && nextBackupCreated ? nextBackupDir : null
        );
        await fsp.rm(rollbackDir, { recursive: true, force: true });
        rolledBack = true;
        pushJobLog(
          buildStarted && nextBackupCreated
            ? 'Rollback erfolgreich: Vorherige Dateien inkl. .next-Build wurden vollstaendig wiederhergestellt.'
            : 'Rollback erfolgreich: Vorherige Dateien wurden vollstaendig wiederhergestellt.'
        );
      } catch (rbErr) {
        pushJobLog(
          `Rollback-Hinweis: ${rbErr instanceof Error ? rbErr.message : 'Teilweise fehlgeschlagen'}`
        );
      }
    } else {
      await fsp.rm(rollbackDir, { recursive: true, force: true }).catch(() => {});
    }

    if (global._hrUpdateRunState) {
      global._hrUpdateRunState.status = 'failed';
      global._hrUpdateRunState.stage = rolledBack
        ? 'Fehlgeschlagen (Rollback ausgefuehrt)'
        : 'Fehlgeschlagen';
      global._hrUpdateRunState.finishedAt = new Date().toISOString();
      global._hrUpdateRunState.rolledBack = rolledBack;
      global._hrUpdateRunState.error = errMsg;
    }

    await logActivitySafe(
      'system_update_failed',
      `GitHub-Update fehlgeschlagen: ${errMsg}${rolledBack ? ' (Automatisches Rollback ausgefuehrt)' : ''}`
    );
  }
}

function getLocalTodayAndTime(): { ymd: string; hhmm: string } {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    ymd: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    hhmm: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}

async function runDailySchedulerTick() {
  if (global._hrUpdaterSchedulerTicking) return;
  global._hrUpdaterSchedulerTicking = true;
  try {
    const { settings } = await getSystemUpdateSettings();
    if (!settings.dailyCheckEnabled) return;
    if (!settings.repoOwner || !settings.repoName) return;

    const { ymd, hhmm } = getLocalTodayAndTime();
    if (settings.lastScheduledDate === ymd) return;
    if (hhmm < settings.dailyCheckTime) return;

    // Sofort heutigen Tag markieren, um Doppelausfuehrung zu verhindern
    const db = await getDb();
    const col = db.collection<StoredUpdaterDoc>('system_settings');
    await col.updateOne(
      { _id: SYSTEM_UPDATER_DOC_ID },
      { $set: { lastScheduledDate: ymd } },
      { upsert: true }
    );

    const check = await checkForGitHubUpdates('scheduled');
    if (check.status === 'update_available' && check.updateAvailable && settings.autoInstallEnabled) {
      await startSystemUpdateJob({
        triggeredBy: 'Auto-Updater (Taeglich)',
        isScheduled: true,
        forceInstall: false,
      });
    }
  } catch (err) {
    console.error('Daily GitHub-Updater tick failed:', err);
  } finally {
    global._hrUpdaterSchedulerTicking = false;
  }
}

/**
 * Startet den Hintergrund-Timer fuer die taegliche GitHub-Updatepruefung (alle 5 Minuten Tick).
 * Idempotent: laeuft pro Node.js-Prozess garantiert nur einmal.
 */
export function ensureUpdateSchedulerStarted() {
  if (global._hrUpdaterSchedulerTimer) return;
  global._hrUpdaterSchedulerTimer = setInterval(() => {
    void runDailySchedulerTick();
  }, 5 * 60 * 1000);
  if (typeof global._hrUpdaterSchedulerTimer.unref === 'function') {
    global._hrUpdaterSchedulerTimer.unref();
  }
  // Kurzer initialer Check 20 Sekunden nach Serverstart
  const bootTimer = setTimeout(() => {
    void runDailySchedulerTick();
  }, 20_000);
  if (typeof bootTimer.unref === 'function') {
    bootTimer.unref();
  }
}
