import { ChatWarningRecord, UserRecord } from '@/types';

export interface EffectiveChatMuteStatus {
  isMuted: boolean;
  mutedUntil: string | null;
  reason: string | null;
  mutedByName: string | null;
  mutedAt: string | null;
}

export function getEffectiveChatMuteStatus(
  user?: Pick<
    UserRecord,
    'role' | 'chatMuted' | 'chatMutedUntil' | 'chatMuteReason' | 'chatMutedByName' | 'chatMutedAt'
  > | null
): EffectiveChatMuteStatus {
  if (!user || user.role === 'admin' || !user.chatMuted) {
    return {
      isMuted: false,
      mutedUntil: null,
      reason: null,
      mutedByName: null,
      mutedAt: null,
    };
  }

  if (user.chatMutedUntil) {
    const untilMs = new Date(user.chatMutedUntil).getTime();
    if (!Number.isNaN(untilMs) && untilMs <= Date.now()) {
      return {
        isMuted: false,
        mutedUntil: null,
        reason: null,
        mutedByName: null,
        mutedAt: null,
      };
    }
  }

  return {
    isMuted: true,
    mutedUntil: user.chatMutedUntil || null,
    reason: user.chatMuteReason || null,
    mutedByName: user.chatMutedByName || null,
    mutedAt: user.chatMutedAt || null,
  };
}

export function isUserChatMuted(
  user?: Pick<
    UserRecord,
    'role' | 'chatMuted' | 'chatMutedUntil' | 'chatMuteReason' | 'chatMutedByName' | 'chatMutedAt'
  > | null
): boolean {
  return getEffectiveChatMuteStatus(user).isMuted;
}

export function formatMuteUntilDe(iso?: string | null): string {
  if (!iso) return 'dauerhaft (bis zur Aufhebung durch einen Admin)';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'dauerhaft';
  return `bis ${d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })} um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

export function getUnacknowledgedWarnings(
  warnings?: ChatWarningRecord[] | null
): ChatWarningRecord[] {
  if (!Array.isArray(warnings)) return [];
  return warnings.filter((w) => !w.acknowledgedAt);
}

export const MUTE_DURATION_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: '15 Min.', minutes: 15 },
  { label: '1 Std.', minutes: 60 },
  { label: '24 Std.', minutes: 1440 },
  { label: '7 Tage', minutes: 10080 },
  { label: 'Dauerhaft', minutes: 0 },
];
