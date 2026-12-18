'use client';

import { NotificationSoundPreset } from '@/types';

export type SoundEventKind = 'chat' | 'notification' | 'urgent';

export interface SoundPresetInfo {
  id: NotificationSoundPreset;
  emoji: string;
  label: string;
  desc: string;
}

export const NOTIFICATION_SOUND_PRESETS: SoundPresetInfo[] = [
  {
    id: 'chime',
    emoji: '🔔',
    label: 'Sanftes Glöckchen',
    desc: 'Warmer, angenehmer Zweiklang (Standard)',
  },
  {
    id: 'pop',
    emoji: '💬',
    label: 'Sanfter Plopp',
    desc: 'Kurzer, moderner Messenger-Ton',
  },
  {
    id: 'melody',
    emoji: '🎵',
    label: 'Freundliche Melodie',
    desc: 'Fröhlicher Dreiklang – ideal für Kinder & Events',
  },
  {
    id: 'bell',
    emoji: '🛎️',
    label: 'Helles Klingeln',
    desc: 'Klarer, gut hörbarer Glockenton',
  },
  {
    id: 'stall',
    emoji: '🐴',
    label: 'Hof-Glocke',
    desc: 'Kräftiger Doppelklang wie eine Stallglocke',
  },
  {
    id: 'mute',
    emoji: '🔇',
    label: 'Lautlos',
    desc: 'Keine Töne abspielen',
  },
];

export const SOUND_VOLUME_LEVELS: Array<{ value: number; label: string }> = [
  { value: 0.35, label: 'Leise' },
  { value: 0.65, label: 'Mittel' },
  { value: 1.0, label: 'Laut' },
];

interface ActiveSoundPrefs {
  enabled: boolean;
  preset: NotificationSoundPreset;
  volume: number;
  isDnd: boolean;
}

const SOUND_LS_KEY = 'hr_cloud_sound_prefs_v1';
const COOLDOWN_MS = 1200;

let audioCtx: AudioContext | null = null;
let unlockBound = false;
let lastPlayedAt = 0;

let activePrefs: ActiveSoundPrefs = {
  enabled: true,
  preset: 'chime',
  volume: 0.65,
  isDnd: false,
};

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

/** Entsperrt die Web Audio API lautlos beim ersten Klick/Tipp (Browser-Autoplay-Schutz) */
export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

export function setActiveSoundPrefs(prefs: Partial<ActiveSoundPrefs>): void {
  activePrefs = {
    enabled: prefs.enabled !== undefined ? Boolean(prefs.enabled) : activePrefs.enabled,
    preset: prefs.preset || activePrefs.preset,
    volume:
      typeof prefs.volume === 'number' && !Number.isNaN(prefs.volume)
        ? Math.max(0.1, Math.min(1.0, prefs.volume))
        : activePrefs.volume,
    isDnd: prefs.isDnd !== undefined ? Boolean(prefs.isDnd) : activePrefs.isDnd,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        SOUND_LS_KEY,
        JSON.stringify({
          enabled: activePrefs.enabled,
          preset: activePrefs.preset,
          volume: activePrefs.volume,
        })
      );
    } catch {
      // ignorieren
    }
  }
}

export function getActiveSoundPrefs(): ActiveSoundPrefs {
  return { ...activePrefs };
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    type?: OscillatorType;
    gain: number;
  }
): void {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, now + opts.duration);
  }

  // Sanfter Attack & exponentieller Ausklang (kein Knacksen!)
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), now + 0.014);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

function renderPreset(
  ctx: AudioContext,
  preset: NotificationSoundPreset,
  kind: SoundEventKind,
  volume: number
): void {
  if (preset === 'mute') return;
  const vol = Math.max(0.05, Math.min(1.0, volume)) * 0.32;

  if (preset === 'pop') {
    if (kind === 'chat') {
      scheduleTone(ctx, { freq: 520, endFreq: 860, startOffset: 0, duration: 0.11, type: 'sine', gain: vol * 1.1 });
    } else if (kind === 'urgent') {
      scheduleTone(ctx, { freq: 520, endFreq: 880, startOffset: 0, duration: 0.12, type: 'sine', gain: vol * 1.15 });
      scheduleTone(ctx, { freq: 620, endFreq: 1040, startOffset: 0.16, duration: 0.14, type: 'sine', gain: vol * 1.15 });
    } else {
      scheduleTone(ctx, { freq: 480, endFreq: 760, startOffset: 0, duration: 0.11, type: 'sine', gain: vol });
      scheduleTone(ctx, { freq: 700, endFreq: 980, startOffset: 0.11, duration: 0.13, type: 'sine', gain: vol * 0.9 });
    }
    return;
  }

  if (preset === 'melody') {
    if (kind === 'chat') {
      scheduleTone(ctx, { freq: 587.33, startOffset: 0, duration: 0.16, type: 'triangle', gain: vol });
      scheduleTone(ctx, { freq: 880.0, startOffset: 0.09, duration: 0.24, type: 'triangle', gain: vol * 0.9 });
    } else if (kind === 'urgent') {
      scheduleTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.15, type: 'triangle', gain: vol * 1.1 });
      scheduleTone(ctx, { freq: 659.25, startOffset: 0.12, duration: 0.15, type: 'triangle', gain: vol * 1.1 });
      scheduleTone(ctx, { freq: 783.99, startOffset: 0.24, duration: 0.18, type: 'triangle', gain: vol * 1.1 });
      scheduleTone(ctx, { freq: 1046.5, startOffset: 0.36, duration: 0.34, type: 'sine', gain: vol });
    } else {
      scheduleTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.16, type: 'triangle', gain: vol });
      scheduleTone(ctx, { freq: 659.25, startOffset: 0.1, duration: 0.18, type: 'triangle', gain: vol });
      scheduleTone(ctx, { freq: 783.99, startOffset: 0.2, duration: 0.32, type: 'sine', gain: vol * 0.95 });
    }
    return;
  }

  if (preset === 'bell') {
    const playBellHit = (offset: number, baseFreq: number) => {
      scheduleTone(ctx, { freq: baseFreq, startOffset: offset, duration: 0.45, type: 'sine', gain: vol });
      scheduleTone(ctx, { freq: baseFreq * 2.0, startOffset: offset, duration: 0.28, type: 'sine', gain: vol * 0.35 });
      scheduleTone(ctx, { freq: baseFreq * 3.01, startOffset: offset, duration: 0.16, type: 'sine', gain: vol * 0.15 });
    };
    if (kind === 'chat') {
      playBellHit(0, 1046.5);
    } else if (kind === 'urgent') {
      playBellHit(0, 987.77);
      playBellHit(0.24, 1174.66);
    } else {
      playBellHit(0, 880);
      playBellHit(0.18, 1174.66);
    }
    return;
  }

  if (preset === 'stall') {
    const playBronze = (offset: number, base: number) => {
      scheduleTone(ctx, { freq: base, startOffset: offset, duration: 0.52, type: 'triangle', gain: vol * 0.95 });
      scheduleTone(ctx, { freq: base * 1.5, startOffset: offset, duration: 0.35, type: 'sine', gain: vol * 0.4 });
      scheduleTone(ctx, { freq: base * 2.4, startOffset: offset, duration: 0.2, type: 'sine', gain: vol * 0.18 });
    };
    if (kind === 'chat') {
      playBronze(0, 587.33);
    } else if (kind === 'urgent') {
      playBronze(0, 523.25);
      playBronze(0.24, 659.25);
      playBronze(0.48, 783.99);
    } else {
      playBronze(0, 523.25);
      playBronze(0.22, 659.25);
    }
    return;
  }

  // Standard: 'chime' (Sanftes Gloeckchen)
  if (kind === 'chat') {
    scheduleTone(ctx, { freq: 783.99, startOffset: 0, duration: 0.18, type: 'sine', gain: vol * 0.95 });
    scheduleTone(ctx, { freq: 1046.5, startOffset: 0.08, duration: 0.26, type: 'sine', gain: vol * 0.75 });
  } else if (kind === 'urgent') {
    scheduleTone(ctx, { freq: 740.0, startOffset: 0, duration: 0.2, type: 'sine', gain: vol * 1.1 });
    scheduleTone(ctx, { freq: 987.77, startOffset: 0.11, duration: 0.22, type: 'sine', gain: vol * 1.0 });
    scheduleTone(ctx, { freq: 740.0, startOffset: 0.34, duration: 0.2, type: 'sine', gain: vol * 1.05 });
    scheduleTone(ctx, { freq: 1174.66, startOffset: 0.45, duration: 0.32, type: 'sine', gain: vol * 0.95 });
  } else {
    scheduleTone(ctx, { freq: 659.25, startOffset: 0, duration: 0.24, type: 'sine', gain: vol });
    scheduleTone(ctx, { freq: 987.77, startOffset: 0.11, duration: 0.36, type: 'sine', gain: vol * 0.85 });
  }
}

/** Spielt den konfigurierten Benachrichtigungston ab (mit Anti-Spam-Cooldown & DND-Schutz) */
export function playNotificationSound(kind: SoundEventKind = 'notification'): boolean {
  if (!activePrefs.enabled || activePrefs.preset === 'mute' || activePrefs.isDnd) {
    return false;
  }
  const now = Date.now();
  if (now - lastPlayedAt < COOLDOWN_MS) {
    return false;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;

  lastPlayedAt = now;
  const run = () => {
    try {
      renderPreset(ctx, activePrefs.preset, kind, activePrefs.volume);
    } catch {
      // Audio-Fehler ignorieren
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(run).catch(() => {});
  } else {
    run();
  }
  return true;
}

/** Spielt einen Vorschau-/Testton sofort ab (ignoriert Cooldown & DND) */
export function playTestSound(
  preset: NotificationSoundPreset,
  volume = 0.65,
  kind: SoundEventKind = 'notification'
): void {
  if (preset === 'mute') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const run = () => {
    try {
      renderPreset(ctx, preset, kind, volume);
    } catch {
      // ignorieren
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(run).catch(() => {});
  } else {
    run();
  }
}
