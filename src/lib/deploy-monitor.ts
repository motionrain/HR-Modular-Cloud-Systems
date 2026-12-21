import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { getCollections, getDb } from '@/lib/db';
import { createNotifications } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import {
  ChatMessage,
  DeployActiveInfo,
  DeployInstalledState,
  DeployMonitorLiveStatus,
  DeployMonitorSettings,
  UserRecord,
} from '@/types';

const execFileAsync = promisify(execFile);

export const DEPLOY_MONITOR_DOC_ID = 'deploy_monitor_config';
const DEPLOY_SERVICE_NAME = 'hr-cloud-deploy.service';
const POLL_INTERVAL_MS = 15_000;

interface StoredDeployMonitorDoc {
  _id: 'deploy_monitor_config';
  settings: DeployMonitorSettings;
  initialized?: boolean;
  lastNotifiedStartKey?: string | null;
  lastNotifiedInstalledSha?: string | null;
  lastNotifiedFailedSha?: string | null;
  updatedAt?: string | null;
}

export const DEFAULT_DEPLOY_MONITOR_SETTINGS: DeployMonitorSettings = {
  enabled: true,
  notifyAdminsPush: true,
  notifyOnStart: true,
  notifyOnSuccess: true,
  notifyOnError: true,
  chatChannelId: null,
  updatedAt: null,
  updatedBy: null,
};

declare global {
  // eslint-disable-next-line no-var
  var _hrDeployMonitorTimer: ReturnType<typeof setInterval> | undefined;
  // eslint-disable-next-line no-var
  var _hrDeployMonitorTicking: boolean | undefined;
}

function getAppDir(): string {
  return process.cwd();
}

function getLockInfoCandidatePaths(): string[] {
  const candidates = [
    path.join(os.homedir(), '.hr-deploy.info'),
    path.join(path.dirname(getAppDir()), '.hr-deploy.info'),
    '/tmp/hr-cloud-deploy.info',
  ];
  return Array.from(new Set(candidates));
}

function getFailedShaPath(): string {
  return path.join(getAppDir(), '.hr-deploy-failed-sha');
}

function getUpdateStatePath(): string {
  return path.join(getAppDir(), '.hr-update-state.json');
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    // EPERM bedeutet: Prozess existiert, gehoert aber anderem User
    return code === 'EPERM';
  }
}

function parseKeyValueFile(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

function computeElapsedSeconds(startedStr: string): number | null {
  if (!startedStr) return null;
  // Format "YYYY-MM-DD HH:MM:SS" -> lokale Serverzeit parsen
  const normalized = startedStr.includes('T') ? startedStr : startedStr.replace(' ', 'T');
  const ts = new Date(normalized).getTime();
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / 1000));
}

async function readActiveDeployInfo(): Promise<DeployActiveInfo | null> {
  for (const filePath of getLockInfoCandidatePaths()) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      if (!raw.trim()) continue;
      const kv = parseKeyValueFile(raw);
      const pidNum = kv.PID ? Number(kv.PID) : null;
      const alive = pidNum !== null && Number.isFinite(pidNum) ? isPidAlive(pidNum) : false;
      if (!alive) continue;

      return {
        pid: pidNum,
        trigger: kv.TRIGGER || 'Auto-Deploy',
        startedAt: kv.STARTED || '',
        phase: kv.PHASE || 'Laeuft...',
        target: kv.TARGET || '',
        elapsedSeconds: computeElapsedSeconds(kv.STARTED || ''),
        isAlive: true,
      };
    } catch {
      // Datei existiert nicht oder nicht lesbar -> naechster Kandidat
    }
  }
  return null;
}

async function readFailedSha(): Promise<string | null> {
  try {
    const raw = (await fs.readFile(getFailedShaPath(), 'utf8')).trim();
    return raw.length >= 7 ? raw : null;
  } catch {
    return null;
  }
}

async function readInstalledState(): Promise<DeployInstalledState | null> {
  try {
    const raw = await fs.readFile(getUpdateStatePath(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<DeployInstalledState>;
    return {
      installedSha: typeof parsed.installedSha === 'string' ? parsed.installedSha : null,
      installedTag: typeof parsed.installedTag === 'string' ? parsed.installedTag : null,
      installedVersion: typeof parsed.installedVersion === 'string' ? parsed.installedVersion : null,
      installedAt: typeof parsed.installedAt === 'string' ? parsed.installedAt : null,
    };
  } catch {
    return null;
  }
}

async function readSystemdServiceState(): Promise<string> {
  if (process.platform !== 'linux') return 'unsupported';
  try {
    const { stdout } = await execFileAsync(
      'systemctl',
      ['is-active', DEPLOY_SERVICE_NAME],
      { timeout: 3000 }
    );
    return (stdout || '').trim() || 'inactive';
  } catch (err) {
    // systemctl is-active liefert Exit-Code 3 bei "inactive" oder "failed"
    const stdout = String((err as { stdout?: string })?.stdout || '').trim();
    return stdout || 'unknown';
  }
}

async function readDeployJournalLogs(lines = 70): Promise<{
  logs: string[];
  available: boolean;
  hint: string | null;
}> {
  if (process.platform !== 'linux') {
    return {
      logs: [],
      available: false,
      hint: 'journalctl-Logs stehen nur auf dem Linux-Server (NUC) zur Verfuegung.',
    };
  }
  try {
    const { stdout } = await execFileAsync(
      'journalctl',
      ['-u', DEPLOY_SERVICE_NAME, '-n', String(lines), '--no-pager', '-o', 'short'],
      { timeout: 4500, maxBuffer: 2 * 1024 * 1024 }
    );
    const arr = (stdout || '')
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0 && !l.startsWith('-- No entries --'));
    return { logs: arr, available: true, hint: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Kein Zugriff auf journalctl';
    return {
      logs: [],
      available: false,
      hint: `journalctl konnte nicht gelesen werden (${msg.slice(0, 110)}).`,
    };
  }
}

export function extractDeployErrorLines(logs: string[]): string[] {
  if (!logs || logs.length === 0) return [];
  const matched: string[] = [];
  for (const line of logs) {
    if (
      /(error TS\d+|Error:|TypeError:|SyntaxError:|Module not found|Failed to|FEHLER:|KRITISCH:|ROLLBACK)/i.test(
        line
      )
    ) {
      // Systemd-Praefix vor auto-deploy.sh[...] etwas kuerzen fuer kompakte Anzeige
      const cleaned = line.replace(/^.*?auto-deploy\.sh\[\d+\]:\s*/, '').trim();
      if (cleaned && !matched.includes(cleaned)) {
        matched.push(cleaned);
      }
    }
  }
  return matched.slice(-14);
}

async function getStoredDoc(): Promise<StoredDeployMonitorDoc> {
  const db = await getDb();
  const col = db.collection<StoredDeployMonitorDoc>('system_settings');
  const existing = await col.findOne({ _id: DEPLOY_MONITOR_DOC_ID });
  if (existing) {
    return {
      ...existing,
      settings: {
        ...DEFAULT_DEPLOY_MONITOR_SETTINGS,
        ...(existing.settings || {}),
      },
    };
  }
  return {
    _id: DEPLOY_MONITOR_DOC_ID,
    settings: { ...DEFAULT_DEPLOY_MONITOR_SETTINGS },
    initialized: false,
    lastNotifiedStartKey: null,
    lastNotifiedInstalledSha: null,
    lastNotifiedFailedSha: null,
    updatedAt: null,
  };
}

export async function getDeployMonitorSettings(): Promise<DeployMonitorSettings> {
  try {
    const doc = await getStoredDoc();
    return doc.settings;
  } catch {
    return { ...DEFAULT_DEPLOY_MONITOR_SETTINGS };
  }
}

export async function saveDeployMonitorSettings(
  patch: Partial<DeployMonitorSettings>,
  actorName: string
): Promise<DeployMonitorSettings> {
  const doc = await getStoredDoc();
  const now = new Date().toISOString();
  const nextSettings: DeployMonitorSettings = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : doc.settings.enabled,
    notifyAdminsPush:
      typeof patch.notifyAdminsPush === 'boolean'
        ? patch.notifyAdminsPush
        : doc.settings.notifyAdminsPush,
    notifyOnStart:
      typeof patch.notifyOnStart === 'boolean'
        ? patch.notifyOnStart
        : doc.settings.notifyOnStart,
    notifyOnSuccess:
      typeof patch.notifyOnSuccess === 'boolean'
        ? patch.notifyOnSuccess
        : doc.settings.notifyOnSuccess,
    notifyOnError:
      typeof patch.notifyOnError === 'boolean'
        ? patch.notifyOnError
        : doc.settings.notifyOnError,
    chatChannelId:
      patch.chatChannelId !== undefined
        ? patch.chatChannelId?.trim() || null
        : doc.settings.chatChannelId,
    updatedAt: now,
    updatedBy: actorName,
  };

  const db = await getDb();
  const col = db.collection<StoredDeployMonitorDoc>('system_settings');
  await col.updateOne(
    { _id: DEPLOY_MONITOR_DOC_ID },
    {
      $set: {
        settings: nextSettings,
        updatedAt: now,
      },
    },
    { upsert: true }
  );
  return nextSettings;
}

export async function getLiveDeployStatus(includeLogs = true): Promise<DeployMonitorLiveStatus> {
  const [activeDeploy, failedSha, installed, timerServiceState, settings, journal] =
    await Promise.all([
      readActiveDeployInfo(),
      readFailedSha(),
      readInstalledState(),
      readSystemdServiceState(),
      getDeployMonitorSettings(),
      includeLogs
        ? readDeployJournalLogs(75)
        : Promise.resolve({ logs: [], available: true, hint: null }),
    ]);

  const isRunning =
    Boolean(activeDeploy && activeDeploy.isAlive) ||
    timerServiceState === 'activating' ||
    timerServiceState === 'active';

  const hasActiveFailure =
    !isRunning &&
    Boolean(failedSha) &&
    failedSha !== installed?.installedSha;

  const state: 'idle' | 'running' | 'failed' = isRunning
    ? 'running'
    : hasActiveFailure
    ? 'failed'
    : 'idle';

  const errorLines = hasActiveFailure ? extractDeployErrorLines(journal.logs) : [];

  return {
    state,
    serviceName: DEPLOY_SERVICE_NAME,
    timerServiceState,
    activeDeploy,
    installed,
    failedSha: hasActiveFailure ? failedSha : null,
    errorLines,
    recentLogs: journal.logs,
    logsAvailable: journal.available,
    logsHint: journal.hint,
    checkedAt: new Date().toISOString(),
    settings,
  };
}

export async function clearFailedDeployMarker(): Promise<{ cleared: boolean }> {
  try {
    await fs.unlink(getFailedShaPath());
    const db = await getDb();
    const col = db.collection<StoredDeployMonitorDoc>('system_settings');
    await col.updateOne(
      { _id: DEPLOY_MONITOR_DOC_ID },
      { $set: { lastNotifiedFailedSha: null } },
      { upsert: true }
    );
    return { cleared: true };
  } catch {
    return { cleared: false };
  }
}

async function dispatchDeployAlert(params: {
  settings: DeployMonitorSettings;
  title: string;
  body: string;
  chatMarkdown: string;
}) {
  const { users, channels, messages } = await getCollections();
  const admins = await users.find({ active: true, role: 'admin' }).toArray();

  if (params.settings.notifyAdminsPush && admins.length > 0) {
    await createNotifications(
      admins.map((adm) => ({
        userId: adm._id,
        type: 'deploy_status',
        title: params.title,
        body: params.body,
        targetModule: 'admin',
        actorName: 'Auto-Deploy',
      }))
    );
  }

  if (params.settings.chatChannelId) {
    const targetCh = await channels.findOne({ _id: params.settings.chatChannelId });
    const sender = admins[0];
    if (targetCh && sender) {
      const now = new Date().toISOString();
      const chatMsg: ChatMessage = {
        _id: crypto.randomUUID(),
        channelId: targetCh._id,
        senderId: sender._id,
        senderUsername: sender.username,
        senderDisplayName: 'Auto-Deploy Bot',
        senderAvatarUrl: sender.profile?.avatarUrl || null,
        senderRole: 'admin',
        content: params.chatMarkdown.slice(0, 3800),
        reactions: [],
        pinned: false,
        createdAt: now,
      };
      await messages.insertOne(chatMsg);
      publishRealtimeEvent({
        topic: 'chat',
        action: 'message_created',
        actorId: null,
        channelId: targetCh._id,
        targetUserIds: !targetCh.isPublic ? targetCh.members : null,
        message: chatMsg,
      });
    }
  }
}

export async function sendTestDeployNotification(
  actor: Pick<UserRecord, '_id' | 'username' | 'profile'>
): Promise<void> {
  const settings = await getDeployMonitorSettings();
  const actorName = actor.profile?.displayName || actor.username;
  await dispatchDeployAlert({
    settings: { ...settings, notifyAdminsPush: true },
    title: 'Auto-Deploy Monitor: Test erfolgreich',
    body: `Die Live-Ueberwachung auf dem NUC ist aktiv (ausgeloest von ${actorName}). Bei Start, Erfolg und Fehlern wirst du ab sofort benachrichtigt.`,
    chatMarkdown: `🤖 **Auto-Deploy Monitor (Test)**\nDie Live-Überwachung auf dem NUC ist aktiv (getestet von **${actorName}**). Zukünftige Deployments & Build-Fehler erscheinen automatisch hier.`,
  });
}

function isRealBuildInProgress(active: DeployActiveInfo | null): boolean {
  if (!active || !active.isAlive) return false;
  if (active.target && active.target.trim().length > 0) return true;
  const p = (active.phase || '').toLowerCase();
  if (!p || p.includes('pruefe github') || p.includes('initialisierung')) {
    return false;
  }
  return true;
}

export async function checkAndNotifyDeployEvents(): Promise<void> {
  if (global._hrDeployMonitorTicking) return;
  global._hrDeployMonitorTicking = true;
  try {
    const doc = await getStoredDoc();
    const settings = doc.settings;
    if (!settings.enabled) return;

    const [activeDeploy, failedSha, installed] = await Promise.all([
      readActiveDeployInfo(),
      readFailedSha(),
      readInstalledState(),
    ]);

    const db = await getDb();
    const col = db.collection<StoredDeployMonitorDoc>('system_settings');
    const watermarkPatch: Record<string, unknown> = {};

    // Erster Start des Monitors: Bestehenden aelteren Stand als Baseline setzen,
    // damit beim ersten Boot keine alte Meldung von gestern ausgeloest wird.
    if (!doc.initialized) {
      const installedRecently =
        installed?.installedAt &&
        Date.now() - new Date(installed.installedAt).getTime() < 4 * 60 * 1000;

      watermarkPatch.initialized = true;
      watermarkPatch.settings = settings;
      if (installed?.installedSha && !installedRecently) {
        watermarkPatch.lastNotifiedInstalledSha = installed.installedSha;
      }
      if (failedSha) {
        watermarkPatch.lastNotifiedFailedSha = failedSha;
      }
      await col.updateOne(
        { _id: DEPLOY_MONITOR_DOC_ID },
        { $set: watermarkPatch },
        { upsert: true }
      );
      if (!installedRecently) return;
      doc.initialized = true;
    }

    // 1. EREIGNIS: Echter Build gestartet (nicht der leere 5-Minuten GitHub-Check!)
    if (isRealBuildInProgress(activeDeploy) && activeDeploy) {
      const startKey = `${activeDeploy.pid}:${activeDeploy.startedAt || activeDeploy.target}`;
      if (startKey !== doc.lastNotifiedStartKey) {
        watermarkPatch.lastNotifiedStartKey = startKey;
        if (settings.notifyOnStart) {
          const targetLabel = activeDeploy.target || 'Neuer Commit';
          await dispatchDeployAlert({
            settings,
            title: `Auto-Deploy gestartet: ${targetLabel.slice(0, 60)}`,
            body: `Ausloeser: ${activeDeploy.trigger} • Schritt: ${activeDeploy.phase}`,
            chatMarkdown: `🚀 **Auto-Deploy gestartet**\n• **Commit:** \`${targetLabel}\`\n• **Auslöser:** ${activeDeploy.trigger}\n• **Schritt:** ${activeDeploy.phase}`,
          });
        }
      }
    }

    // 2. EREIGNIS: Build fehlgeschlagen (.hr-deploy-failed-sha neu gesetzt)
    const isFailedNow =
      !activeDeploy?.isAlive &&
      Boolean(failedSha) &&
      failedSha !== installed?.installedSha;

    if (isFailedNow && failedSha && failedSha !== doc.lastNotifiedFailedSha) {
      watermarkPatch.lastNotifiedFailedSha = failedSha;
      if (settings.notifyOnError) {
        const journal = await readDeployJournalLogs(80);
        const errLines = extractDeployErrorLines(journal.logs);
        const shortSha = failedSha.slice(0, 7);
        const errPreview =
          errLines.length > 0
            ? errLines.slice(-4).join(' | ')
            : 'Details im Admin-Center unter System-Updates pruefen.';
        const chatCodeBlock =
          errLines.length > 0
            ? `\n\`\`\`\n${errLines.slice(-8).join('\n')}\n\`\`\``
            : '';

        await dispatchDeployAlert({
          settings,
          title: `Auto-Deploy FEHLGESCHLAGEN (${shortSha})`,
          body: `Live-Cloud laeuft unveraendert weiter. ${errPreview}`.slice(0, 380),
          chatMarkdown: `❌ **Auto-Deploy FEHLGESCHLAGEN** (Commit \`${shortSha}\`)\nDie Live-Cloud läuft geschützt unverändert weiter.${chatCodeBlock}`,
        });
      }
    }

    // 3. EREIGNIS: Neues Update erfolgreich live (.hr-update-state.json aktualisiert)
    if (
      !activeDeploy?.isAlive &&
      installed?.installedSha &&
      installed.installedSha !== doc.lastNotifiedInstalledSha
    ) {
      watermarkPatch.lastNotifiedInstalledSha = installed.installedSha;
      watermarkPatch.lastNotifiedFailedSha = null;
      if (settings.notifyOnSuccess) {
        const shortSha = installed.installedSha.slice(0, 7);
        const ver = installed.installedVersion ? ` (v${installed.installedVersion})` : '';
        await dispatchDeployAlert({
          settings,
          title: `Auto-Deploy ERFOLGREICH: ${shortSha}${ver}`,
          body: `Das neue Update ist jetzt live auf dem NUC. Bei Bedarf Seite kurz mit Strg+F5 neu laden.`,
          chatMarkdown: `✅ **Auto-Deploy ERFOLGREICH**\nCommit \`${shortSha}\`${ver} ist jetzt live!`,
        });
      }
    }

    if (Object.keys(watermarkPatch).length > 0) {
      watermarkPatch.updatedAt = new Date().toISOString();
      await col.updateOne(
        { _id: DEPLOY_MONITOR_DOC_ID },
        { $set: watermarkPatch },
        { upsert: true }
      );
    }
  } catch (err) {
    console.error('checkAndNotifyDeployEvents error:', err);
  } finally {
    global._hrDeployMonitorTicking = false;
  }
}

export function ensureDeployMonitorStarted(): void {
  if (global._hrDeployMonitorTimer) return;
  const timer = setInterval(() => {
    void checkAndNotifyDeployEvents();
  }, POLL_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  global._hrDeployMonitorTimer = timer;

  // Einmaliger Schnell-Check 2,5 Sekunden nach Serverstart (erkennt direkt einen frischen Neustart nach Update!)
  const bootTimer = setTimeout(() => {
    void checkAndNotifyDeployEvents();
  }, 2500);
  if (typeof bootTimer.unref === 'function') {
    bootTimer.unref();
  }
}
