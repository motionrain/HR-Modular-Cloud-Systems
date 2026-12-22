import {
  AvatarEffectIntensity,
  AvatarEffectType,
  NameStyleEffectType,
  ProfileBannerEffectType,
  StatusLightEffectType,
  UserAvatarEffectConfig,
} from '@/types';

export interface AvatarEffectPresetMeta {
  id: AvatarEffectType;
  label: string;
  badge: string;
  description: string;
  defaultColor: string;
  defaultSecondary: string;
  isNew?: boolean;
  palettes: Array<{ name: string; color: string; secondary: string }>;
}

export interface ProfileBannerPresetMeta {
  id: ProfileBannerEffectType;
  label: string;
  badge: string;
  description: string;
}

export const DEFAULT_AVATAR_EFFECT: UserAvatarEffectConfig = {
  effect: 'none',
  color: '#FF4500',
  secondaryColor: '#FDE047',
  statusEffect: 'solid',
  nameEffect: 'none',
  intensity: 'normal',
  bannerEffect: 'none',
  bannerApplyToCard: false,
};

export const AVATAR_EFFECT_PRESETS: AvatarEffectPresetMeta[] = [
  {
    id: 'none',
    label: 'Kein Rahmen',
    badge: 'Standard',
    description: 'Schlichtes Profilbild (Status-Leuchte & Profil-Hintergrund frei wählbar).',
    defaultColor: '#1473E6',
    defaultSecondary: '#38BDF8',
    palettes: [
      { name: 'Studio Blau', color: '#1473E6', secondary: '#38BDF8' },
    ],
  },
  {
    id: 'rune_ring',
    label: 'Runen-Rad & Mystik',
    badge: 'ᛟ Favorit',
    description: 'Langsam rotierender, glühender Elder-Futhark-Runenring mit Licht-Aura.',
    defaultColor: '#38BDF8',
    defaultSecondary: '#F59E0B',
    palettes: [
      { name: 'Eis & Gold', color: '#38BDF8', secondary: '#F59E0B' },
      { name: 'Altes Gold', color: '#D97706', secondary: '#FEF08A' },
      { name: 'Blut-Rune', color: '#DC2626', secondary: '#FB923C' },
      { name: 'Wald-Smaragd', color: '#10B981', secondary: '#6EE7B7' },
      { name: 'Odin-Violett', color: '#8B5CF6', secondary: '#38BDF8' },
    ],
  },
  {
    id: 'flames',
    label: 'Realistische Flammen',
    badge: '🔥 Upgrade',
    description: 'Mehrschichtig züngelnde Feuerzungen mit heißem Kern & wirbelnden Glutfunken.',
    defaultColor: '#FF4500',
    defaultSecondary: '#FDE047',
    palettes: [
      { name: 'Echtes Feuer', color: '#FF4500', secondary: '#FDE047' },
      { name: 'Plasma-Blau', color: '#0284C7', secondary: '#67E8F9' },
      { name: 'Drachen-Smaragd', color: '#16A34A', secondary: '#BEF264' },
      { name: 'Arkan-Violett', color: '#9333EA', secondary: '#F472B6' },
      { name: 'Weißgold-Glut', color: '#F59E0B', secondary: '#FEF9C3' },
      { name: 'Neon-Pink', color: '#EC4899', secondary: '#FDA4AF' },
    ],
  },
  {
    id: 'lightning',
    label: 'Verzweigte Tesla-Blitze',
    badge: '⚡ Upgrade',
    description: 'Asynchron zuckende, verzweigte Lichtbögen mit Plasma-Glow & weißem Kern.',
    defaultColor: '#06B6D4',
    defaultSecondary: '#E0F2FE',
    palettes: [
      { name: 'Tesla-Cyan', color: '#06B6D4', secondary: '#E0F2FE' },
      { name: 'Sturm-Violett', color: '#8B5CF6', secondary: '#F5D0FE' },
      { name: 'Donner-Gold', color: '#EAB308', secondary: '#FEF9C3' },
      { name: 'Hochrot-Entladung', color: '#EF4444', secondary: '#FEE2E2' },
      { name: 'Bio-Volt', color: '#22C55E', secondary: '#DCFCE7' },
    ],
  },
  {
    id: 'matrix',
    label: 'Binärcode-Regen',
    badge: '01 Upgrade',
    description: 'Dichter, strömender Regen aus reinen 0- und 1-Kolonnen mit Leucht-Spitzen.',
    defaultColor: '#22C55E',
    defaultSecondary: '#BBF7D0',
    palettes: [
      { name: 'Classic Grün', color: '#22C55E', secondary: '#BBF7D0' },
      { name: 'Cyber-Cyan', color: '#06B6D4', secondary: '#CFFAFE' },
      { name: 'Alarm-Rot', color: '#EF4444', secondary: '#FECACA' },
      { name: 'Gold-Binary', color: '#F59E0B', secondary: '#FEF08A' },
      { name: 'Synth-Violett', color: '#A855F7', secondary: '#F3E8FF' },
    ],
  },
  {
    id: 'nordic_compass',
    label: 'Vegvisir Runen-Kompass',
    badge: 'ᛉ NEU',
    description: 'Mystischer nordischer Kompass mit 8 Runen-Armen & Doppel-Ring-Siegel.',
    defaultColor: '#F59E0B',
    defaultSecondary: '#38BDF8',
    isNew: true,
    palettes: [
      { name: 'Gold & Eis', color: '#F59E0B', secondary: '#38BDF8' },
      { name: 'Blut & Bronze', color: '#DC2626', secondary: '#F59E0B' },
      { name: 'Nebelsilber', color: '#94A3B8', secondary: '#E2E8F0' },
      { name: 'Natur-Smaragd', color: '#10B981', secondary: '#FDE047' },
    ],
  },
  {
    id: 'black_hole',
    label: 'Schwarzes Loch',
    badge: '🕳️ NEU',
    description: 'Gekippte, glühende Akkretionsscheibe mit gravitationsgebeugtem Lichtring.',
    defaultColor: '#F97316',
    defaultSecondary: '#A855F7',
    isNew: true,
    palettes: [
      { name: 'Gargantua-Gold', color: '#F97316', secondary: '#FEF08A' },
      { name: 'Void-Violett', color: '#7C3AED', secondary: '#38BDF8' },
      { name: 'Roter Riese', color: '#EF4444', secondary: '#F59E0B' },
      { name: 'Quasar-Cyan', color: '#06B6D4', secondary: '#F472B6' },
    ],
  },
  {
    id: 'plasma_vortex',
    label: 'Plasma-Portal',
    badge: '🌀 NEU',
    description: 'Zwei gegenläufig rotierende Energie-Strudel mit Funken wie ein Sprungtor.',
    defaultColor: '#F97316',
    defaultSecondary: '#38BDF8',
    isNew: true,
    palettes: [
      { name: 'Magie-Portal', color: '#F97316', secondary: '#FDE047' },
      { name: 'Warp-Blau', color: '#2563EB', secondary: '#67E8F9' },
      { name: 'Rift-Violett', color: '#9333EA', secondary: '#F472B6' },
      { name: 'Emerald-Gate', color: '#10B981', secondary: '#A3E635' },
    ],
  },
  {
    id: 'solar_eclipse',
    label: 'Sonnenfinsternis',
    badge: 'eclipse NEU'.replace('eclipse', '🌑'),
    description: 'Strahlende Sonnen-Korona mit rotierenden Strahlen & Diamantring-Blitz.',
    defaultColor: '#F59E0B',
    defaultSecondary: '#FFFFFF',
    isNew: true,
    palettes: [
      { name: 'Totale Korona', color: '#F59E0B', secondary: '#FFFBEB' },
      { name: 'Blutmond', color: '#DC2626', secondary: '#FCA5A5' },
      { name: 'Blaue Sonne', color: '#0284C7', secondary: '#E0F2FE' },
      { name: 'Gift-Sonne', color: '#84CC16', secondary: '#ECFCCB' },
    ],
  },
  {
    id: 'cyber_hex',
    label: 'Hex-Kraftfeld',
    badge: '⬡ NEU',
    description: 'Sci-Fi-Wabenschild mit rotierendem Segment-Rahmen & wandernder Scan-Welle.',
    defaultColor: '#0EA5E9',
    defaultSecondary: '#22D3EE',
    isNew: true,
    palettes: [
      { name: 'Starship-Blau', color: '#0EA5E9', secondary: '#67E8F9' },
      { name: 'Taktik-Grün', color: '#10B981', secondary: '#6EE7B7' },
      { name: 'Deflector-Gold', color: '#F59E0B', secondary: '#FDE68A' },
      { name: 'Schild-Rot', color: '#F43F5E', secondary: '#FDA4AF' },
    ],
  },
  {
    id: 'sakura_petals',
    label: 'Blüten- & Funken-Sturm',
    badge: '🌸 NEU',
    description: 'Schwebende, leicht taumelnde Blütenblätter bzw. Kristall-Partikel rundum.',
    defaultColor: '#EC4899',
    defaultSecondary: '#FCE7F3',
    isNew: true,
    palettes: [
      { name: 'Kirschblüte', color: '#EC4899', secondary: '#FCE7F3' },
      { name: 'Herbstgold', color: '#D97706', secondary: '#FEF08A' },
      { name: 'Phoenix-Glut', color: '#EF4444', secondary: '#FDE047' },
      { name: 'Eis-Kristalle', color: '#38BDF8', secondary: '#E0F2FE' },
    ],
  },
  {
    id: 'royal_crown',
    label: 'Royal-Krone & Funken',
    badge: '👑 VIP',
    description: 'Schwebende animierte Krone über dem Profilbild mit glitzernden Sternen.',
    defaultColor: '#F59E0B',
    defaultSecondary: '#FEF08A',
    palettes: [
      { name: 'Kaisergold', color: '#F59E0B', secondary: '#FEF08A' },
      { name: 'Platin-Silber', color: '#94A3B8', secondary: '#F8FAFC' },
      { name: 'Rubin-Krone', color: '#E11D48', secondary: '#FDA4AF' },
      { name: 'Saphir-König', color: '#2563EB', secondary: '#93C5FD' },
    ],
  },
  {
    id: 'cyber_radar',
    label: 'Cyber-Radar / HUD',
    badge: '🎯 HUD',
    description: 'Rotierender Sci-Fi-Scanner mit Ziel-Segmenten und Laser-Sweep.',
    defaultColor: '#0EA5E9',
    defaultSecondary: '#22D3EE',
    palettes: [
      { name: 'Cockpit-Blau', color: '#0EA5E9', secondary: '#22D3EE' },
      { name: 'Taktik-Grün', color: '#10B981', secondary: '#34D399' },
      { name: 'Alarm-Rot', color: '#F43F5E', secondary: '#FB7185' },
      { name: 'Bernstein-HUD', color: '#F59E0B', secondary: '#FBBF24' },
    ],
  },
  {
    id: 'aurora',
    label: 'Polarlicht / Prisma',
    badge: '🌈 Aurora',
    description: 'Flüssig rotierender Nordlicht-Verlauf mit sanftem Glow.',
    defaultColor: '#10B981',
    defaultSecondary: '#8B5CF6',
    palettes: [
      { name: 'Nordlicht', color: '#10B981', secondary: '#8B5CF6' },
      { name: 'Sonnenuntergang', color: '#F97316', secondary: '#EC4899' },
      { name: 'Ozean-Welle', color: '#0284C7', secondary: '#2DD4BF' },
      { name: 'Cyber-Synth', color: '#EC4899', secondary: '#06B6D4' },
    ],
  },
  {
    id: 'galaxy_orbit',
    label: 'Galaxie-Orbit',
    badge: '🌌 Orbit',
    description: 'Zwei leuchtende Energie-Kometen kreisen dauerhaft um deinen Avatar.',
    defaultColor: '#6366F1',
    defaultSecondary: '#38BDF8',
    palettes: [
      { name: 'Deep Space', color: '#6366F1', secondary: '#38BDF8' },
      { name: 'Supernova', color: '#F97316', secondary: '#FDE047' },
      { name: 'Nebula-Pink', color: '#D946EF', secondary: '#67E8F9' },
      { name: 'Smaragd-Komet', color: '#10B981', secondary: '#A7F3D0' },
    ],
  },
  {
    id: 'frost',
    label: 'Eis-Kristall / Frost',
    badge: '❄️ Frost',
    description: 'Kühl schimmernder Eis-Rand mit funkelnden Kristall-Spitzen.',
    defaultColor: '#38BDF8',
    defaultSecondary: '#E0F2FE',
    palettes: [
      { name: 'Gletscher', color: '#38BDF8', secondary: '#E0F2FE' },
      { name: 'Arktis-Mint', color: '#2DD4BF', secondary: '#CCFBF1' },
      { name: 'Kristall-Lila', color: '#A78BFA', secondary: '#EDE9FE' },
    ],
  },
  {
    id: 'neon_pulse',
    label: 'Neon-Herzschlag',
    badge: '💓 Pulse',
    description: 'Rhythmisch pulsierende Doppel-Neon-Schockwelle rund um das Bild.',
    defaultColor: '#F43F5E',
    defaultSecondary: '#FB7185',
    palettes: [
      { name: 'Neon-Rot', color: '#F43F5E', secondary: '#FB7185' },
      { name: 'Electric-Blue', color: '#3B82F6', secondary: '#60A5FA' },
      { name: 'Laser-Grün', color: '#22C55E', secondary: '#4ADE80' },
      { name: 'Ultra-Violett', color: '#A855F7', secondary: '#C084FC' },
    ],
  },
];

export const PROFILE_BANNER_EFFECT_OPTIONS: ProfileBannerPresetMeta[] = [
  {
    id: 'none',
    label: 'Standard-Verlauf',
    badge: 'Schlicht',
    description: 'Klassischer Farbverlauf in deiner Rollenfarbe.',
  },
  {
    id: 'binary_rain',
    label: 'Binärcode-Regen',
    badge: '01 Regen',
    description: '18 dichte, fallende Kolonnen aus reinen 0- und 1-Zahlen mit Leuchtspitzen.',
  },
  {
    id: 'rune_magic',
    label: 'Runen-Himmel & Kreis',
    badge: 'ᛟ Runen',
    description: 'Rotierendes großes Runen-Siegel mit langsam aufsteigenden Runen.',
  },
  {
    id: 'fire_embers',
    label: 'Feuerwand & Glut',
    badge: '🔥 Feuer',
    description: 'Lodernde Flammen am unteren Rand mit aufsteigenden Glutfunken.',
  },
  {
    id: 'thunder_storm',
    label: 'Gewitter & Blitze',
    badge: '⚡ Sturm',
    description: 'Sturmhimmel mit aufzuckendem Wetterleuchten und echten Gabel-Blitzen.',
  },
  {
    id: 'starfield',
    label: 'Warp-Sternenhimmel',
    badge: '✨ Space',
    description: 'Tiefer Weltraum mit vorbeiziehenden Sternen & leuchtendem Nebel.',
  },
  {
    id: 'aurora_waves',
    label: 'Polarlicht-Wellen',
    badge: '🌌 Aurora',
    description: 'Weiche, langsam über den Himmel gleitende Nordlicht-Bänder.',
  },
  {
    id: 'cyber_grid',
    label: 'Synthwave-Gitter',
    badge: '🛣️ Grid',
    description: 'Perspektivisches Neon-Gitter mit Horizont-Sonne & Scanline.',
  },
  {
    id: 'matrix_pulse',
    label: 'Schaltkreis-Netz',
    badge: '🔌 Circuit',
    description: 'Digitales Leiterbahn-Netz mit wandernden Daten-Lichtimpulsen.',
  },
  {
    id: 'hex_shield',
    label: 'Hex-Energieschild',
    badge: '⬡ Shield',
    description: 'Leuchtende Waben-Struktur mit überlaufender Schutzschild-Welle.',
  },
];

export const STATUS_LIGHT_OPTIONS: Array<{
  id: StatusLightEffectType;
  label: string;
  desc: string;
}> = [
  { id: 'solid', label: 'Standard (Ruhig)', desc: 'Klassische ruhige Status-LED' },
  { id: 'blink', label: 'Blinkende Status-LED', desc: 'Deutlich blinkende Kontrollleuchte' },
  { id: 'pulse', label: 'Sanftes Atmen', desc: 'Weich auf- und abglühender LED-Halo' },
  { id: 'ping', label: 'Radar-Ping', desc: 'Sichtbare Signalwellen wie ein Funkfeuer' },
  { id: 'strobe', label: 'Doppel-Blitz (Strobe)', desc: 'Schneller Doppel-Impuls wie eine Warnleuchte' },
  { id: 'rainbow', label: 'RGB-Regenbogen', desc: 'Durchlaufende Gaming-LED im Farbspektrum' },
];

export const NAME_EFFECT_OPTIONS: Array<{
  id: NameStyleEffectType;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: 'Normal', desc: 'Standard-Textfarbe' },
  { id: 'glow', label: 'Neon-Glow', desc: 'Dezent leuchtender Schatten in Effekt-Farbe' },
  { id: 'gradient', label: 'Animierter Verlauf', desc: 'Fließender Farbverlauf über deinem Namen' },
];

export const INTENSITY_OPTIONS: Array<{
  id: AvatarEffectIntensity;
  label: string;
}> = [
  { id: 'subtle', label: 'Dezent' },
  { id: 'normal', label: 'Normal' },
  { id: 'intense', label: 'Stark / Auffällig' },
];

const VALID_EFFECTS = new Set<AvatarEffectType>(AVATAR_EFFECT_PRESETS.map((p) => p.id));
const VALID_BANNERS = new Set<ProfileBannerEffectType>(
  PROFILE_BANNER_EFFECT_OPTIONS.map((b) => b.id)
);
const VALID_STATUS = new Set<StatusLightEffectType>(STATUS_LIGHT_OPTIONS.map((s) => s.id));
const VALID_NAME = new Set<NameStyleEffectType>(['none', 'glow', 'gradient']);
const VALID_INTENSITY = new Set<AvatarEffectIntensity>(['subtle', 'normal', 'intense']);

export function normalizeHexColor(raw?: string | null, fallback = '#FF4500'): string {
  const s = (raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  return fallback;
}

export function normalizeAvatarEffectConfig(
  raw?: Partial<UserAvatarEffectConfig> | null
): UserAvatarEffectConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AVATAR_EFFECT };
  }
  const effect: AvatarEffectType =
    raw.effect && VALID_EFFECTS.has(raw.effect) ? raw.effect : 'none';
  const preset = AVATAR_EFFECT_PRESETS.find((p) => p.id === effect) || AVATAR_EFFECT_PRESETS[0];
  const bannerEffect: ProfileBannerEffectType =
    raw.bannerEffect && VALID_BANNERS.has(raw.bannerEffect) ? raw.bannerEffect : 'none';
  return {
    effect,
    color: normalizeHexColor(raw.color, preset.defaultColor),
    secondaryColor: normalizeHexColor(raw.secondaryColor, preset.defaultSecondary),
    statusEffect:
      raw.statusEffect && VALID_STATUS.has(raw.statusEffect) ? raw.statusEffect : 'solid',
    nameEffect: raw.nameEffect && VALID_NAME.has(raw.nameEffect) ? raw.nameEffect : 'none',
    intensity:
      raw.intensity && VALID_INTENSITY.has(raw.intensity) ? raw.intensity : 'normal',
    bannerEffect,
    bannerApplyToCard: Boolean(raw.bannerApplyToCard),
  };
}

export function hasAnyActiveAvatarEffect(cfg?: UserAvatarEffectConfig | null): boolean {
  if (!cfg) return false;
  return Boolean(
    (cfg.effect && cfg.effect !== 'none') ||
      (cfg.statusEffect && cfg.statusEffect !== 'solid') ||
      (cfg.nameEffect && cfg.nameEffect !== 'none') ||
      (cfg.bannerEffect && cfg.bannerEffect !== 'none')
  );
}
