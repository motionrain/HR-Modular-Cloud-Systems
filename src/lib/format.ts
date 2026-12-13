export const ONLINE_WINDOW_MS = 5 * 60 * 1000; // 5 Minuten

export function formatBytesClient(bytes: number): string {
  if (bytes < 0) return 'Unbegrenzt';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export function getQuotaPercent(usedBytes: number, quotaBytes: number): number {
  if (quotaBytes < 0 || quotaBytes === 0) return 0;
  return Math.min(100, Math.round((usedBytes / quotaBytes) * 100));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Ein Benutzer gilt NUR dann als echt online, wenn er aktiv eingeloggt ist
 * (isLoggedIn !== false), nicht auf "Unsichtbar" steht und in den letzten 5 Minuten
 * eine Aktivitaet / Heartbeat gesendet hat.
 */
export function isUserOnline(
  lastSeenAt?: string | null,
  profileStatus?: string,
  isLoggedIn?: boolean
): boolean {
  if (isLoggedIn === false) return false;
  if (profileStatus === 'invisible') return false;
  if (!lastSeenAt) return false;
  const ts = new Date(lastSeenAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < ONLINE_WINDOW_MS;
}

/**
 * Formatiert einen ISO-Zeitstempel relativ auf Deutsch, z. B.:
 * "gerade eben", "vor 12 Minuten", "vor 5 Stunden", "vor 2 Tagen".
 */
export function formatRelativeLastSeen(iso?: string | null): string {
  if (!iso) return 'Noch nie angemeldet';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Unbekannt';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'gerade eben';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins === 1 ? 'vor 1 Minute' : `vor ${mins} Minuten`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? 'vor 1 Stunde' : `vor ${hours} Stunden`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? 'vor 1 Tag' : `vor ${days} Tagen`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? 'vor 1 Monat' : `vor ${months} Monaten`;
  const years = Math.floor(days / 365);
  return years === 1 ? 'vor 1 Jahr' : `vor ${years} Jahren`;
}
