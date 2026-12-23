import {
  AvatarEffectIntensity,
  AvatarEffectSupporterSettings,
  AvatarEffectType,
  NameStyleEffectType,
  ProfileBannerEffectType,
  StatusLightEffectType,
  UserAvatarEffectConfig,
} from '@/types';

export type AvatarEffectCategory = 'all' | 'horse' | 'mystic' | 'elements' | 'scifi';

export interface AvatarEffectPresetMeta {
  id: AvatarEffectType;
  label: string;
  badge: string;
  category: Exclude<AvatarEffectCategory, 'all'>;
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
  isNew?: boolean;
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

export const DEFAULT_SUPPORTER_SETTINGS: AvatarEffectSupporterSettings = {
  enabled: false,
  paypalUrl: '',
  suggestedAmount: '5 €',
  headline: 'Unterstütze unseren Verein & schalte das Style Studio frei ✨',
  description:
    'Mit einer kleinen freiwilligen Spende über PayPal unterstützt du unsere Pferde & die Cloud. Nach deiner Spende klickst du einfach auf „Freischaltung anfragen“ — der Admin schaltet dir alle 22 Effekte & 12 Profil-Hintergründe dauerhaft frei!',
  updatedAt: null,
  updatedBy: null,
};

export function normalizeSupporterSettings(
  raw?: Partial<AvatarEffectSupporterSettings> | null
): AvatarEffectSupporterSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SUPPORTER_SETTINGS };
  }
  const rawUrl = typeof raw.paypalUrl === 'string' ? raw.paypalUrl.trim() : '';
  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 260) : '';
  return {
    enabled: Boolean(raw.enabled),
    paypalUrl: safeUrl,
    suggestedAmount:
      typeof raw.suggestedAmount === 'string' && raw.suggestedAmount.trim()
        ? raw.suggestedAmount.trim().slice(0, 32)
        : DEFAULT_SUPPORTER_SETTINGS.suggestedAmount,
    headline:
      typeof raw.headline === 'string' && raw.headline.trim()
        ? raw.headline.trim().slice(0, 120)
        : DEFAULT_SUPPORTER_SETTINGS.headline,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 480)
        : DEFAULT_SUPPORTER_SETTINGS.description,
    updatedAt: raw.updatedAt || null,
    updatedBy: raw.updatedBy || null,
  };
}

export const AVATAR_EFFECT_CATEGORIES: Array<{
  id: AvatarEffectCategory;
  label: string;
  emoji: string;
}> = [
  { id: 'all', label: 'Alle', emoji: '✨' },
  { id: 'horse', label: 'Pferde & Einhorn', emoji: '🦄' },
  { id: 'mystic', label: 'Runen & VIP', emoji: 'ᛟ' },
  { id: 'elements', label: 'Feuer & Natur', emoji: '🔥' },
  { id: 'scifi', label: 'Sci-Fi & Code', emoji: '🚀' },
];

export const AVATAR_EFFECT_PRESETS: AvatarEffectPresetMeta[] = [
  {
    id: 'none',
    label: 'Kein Rahmen',
    badge: 'Standard',
    category: 'mystic',
    description: 'Schlichtes Profilbild (Status-Leuchte & Profil-Hintergrund frei wählbar).',
    defaultColor: '#1473E6',
    defaultSecondary: '#38BDF8',
    palettes: [{ name: 'Studio Blau', color: '#1473E6', secondary: '#38BDF8' }],
  },
  // === 6 BRANDNEUE PFERDE-, PONY- & EINHORN-EFFEKTE ===
  {
    id: 'unicorn_horn',
    label: 'Einhorn-Magie',
    badge: '🦄 NEU',
    category: 'horse',
    isNew: true,
    description: 'Schwebendes, glitzerndes Einhorn-Horn mit Regenbogen-Aura & Sternenstaub.',
    defaultColor: '#EC4899',
    defaultSecondary: '#38BDF8',
    palettes: [
      { name: 'Regenbogen-Traum', color: '#EC4899', secondary: '#38BDF8' },
      { name: 'Zuckerwatte', color: '#F472B6', secondary: '#C084FC' },
      { name: 'Sternengold', color: '#F59E0B', secondary: '#FEF08A' },
      { name: 'Eis-Einhorn', color: '#38BDF8', secondary: '#E0F2FE' },
    ],
  },
  {
    id: 'golden_horseshoe',
    label: 'Glücks-Hufeisen',
    badge: '🧲 NEU',
    category: 'horse',
    isNew: true,
    description: 'Edel glänzender Hufeisen-Rahmen mit Nagellöchern & funkelndem Glücksglanz.',
    defaultColor: '#F59E0B',
    defaultSecondary: '#FEF08A',
    palettes: [
      { name: 'Glücksgold', color: '#F59E0B', secondary: '#FEF08A' },
      { name: 'Silber-Eisen', color: '#94A3B8', secondary: '#F8FAFC' },
      { name: 'Roségold', color: '#FB7185', secondary: '#FFE4E6' },
      { name: 'Kleeblatt-Grün', color: '#10B981', secondary: '#FDE047' },
    ],
  },
  {
    id: 'pegasus_wings',
    label: 'Pegasus-Flügel',
    badge: '🪽 NEU',
    category: 'horse',
    isNew: true,
    description: 'Sanft schlagende, leuchtende Pegasus-Flügel links & rechts am Profilbild.',
    defaultColor: '#E0F2FE',
    defaultSecondary: '#F59E0B',
    palettes: [
      { name: 'Licht-Pegasus', color: '#E0F2FE', secondary: '#F59E0B' },
      { name: 'Himmels-Blau', color: '#38BDF8', secondary: '#FFFFFF' },
      { name: 'Phönix-Schwingen', color: '#F97316', secondary: '#FDE047' },
      { name: 'Nacht-Pegasus', color: '#A855F7', secondary: '#F472B6' },
    ],
  },
  {
    id: 'galloping_hooves',
    label: 'Hufschlag-Spur',
    badge: '🐎 NEU',
    category: 'horse',
    isNew: true,
    description: 'Umkreisende leuchtende Hufspuren mit aufwirbelndem Gold- & Stallstaub.',
    defaultColor: '#D97706',
    defaultSecondary: '#FDE68A',
    palettes: [
      { name: 'Sonnen-Galopp', color: '#D97706', secondary: '#FDE68A' },
      { name: 'Weide-Smaragd', color: '#10B981', secondary: '#A7F3D0' },
      { name: 'Nacht-Ritt', color: '#38BDF8', secondary: '#E0F2FE' },
      { name: 'Wildpferd-Rot', color: '#EF4444', secondary: '#FDBA74' },
    ],
  },
  {
    id: 'western_lasso',
    label: 'Western-Lasso',
    badge: '🤠 NEU',
    category: 'horse',
    isNew: true,
    description: 'Kreisendes gedrehtes Lasso-Seil rund um dein Bild mit funkelndem Western-Stern.',
    defaultColor: '#D97706',
    defaultSecondary: '#FEF08A',
    palettes: [
      { name: 'Ranch-Seil', color: '#D97706', secondary: '#FEF08A' },
      { name: 'Canyon-Rot', color: '#EA580C', secondary: '#FDE047' },
      { name: 'Sheriff-Silber', color: '#94A3B8', secondary: '#38BDF8' },
      { name: 'Prärie-Grün', color: '#16A34A', secondary: '#FEF08A' },
    ],
  },
  {
    id: 'tournament_rosette',
    label: 'Turnier-Schleife',
    badge: '🎀 NEU',
    category: 'horse',
    isNew: true,
    description: 'Champion-Lorbeerkranz mit glänzender Sieger-Schleife für echte Pferdefans.',
    defaultColor: '#E11D48',
    defaultSecondary: '#FACC15',
    palettes: [
      { name: '1. Platz Gold-Rot', color: '#E11D48', secondary: '#FACC15' },
      { name: 'Sieger-Blau', color: '#2563EB', secondary: '#FDE047' },
      { name: 'Champion-Gold', color: '#F59E0B', secondary: '#FFFFFF' },
      { name: 'Pony-Pink', color: '#EC4899', secondary: '#FDE047' },
    ],
  },
  // === RUNEN, MYSTIK & VIP ===
  {
    id: 'rune_ring',
    label: 'Runen-Rad',
    badge: 'ᛟ Favorit',
    category: 'mystic',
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
    id: 'nordic_compass',
    label: 'Vegvisir-Kompass',
    badge: 'ᛉ Mystik',
    category: 'mystic',
    description: 'Mystischer nordischer Kompass mit 8 Runen-Armen & Doppel-Ring-Siegel.',
    defaultColor: '#F59E0B',
    defaultSecondary: '#38BDF8',
    palettes: [
      { name: 'Gold & Eis', color: '#F59E0B', secondary: '#38BDF8' },
      { name: 'Blut & Bronze', color: '#DC2626', secondary: '#F59E0B' },
      { name: 'Nebelsilber', color: '#94A3B8', secondary: '#E2E8F0' },
      { name: 'Natur-Smaragd', color: '#10B981', secondary: '#FDE047' },
    ],
  },
  {
    id: 'royal_crown',
    label: 'Royal-Krone',
    badge: '👑 VIP',
    category: 'mystic',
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
  // === ELEMENTE & NATUR ===
  {
    id: 'flames',
    label: 'Flammen-Inferno',
    badge: '🔥 Feuer',
    category: 'elements',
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
    label: 'Tesla-Blitze',
    badge: '⚡ Strom',
    category: 'elements',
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
    id: 'frost',
    label: 'Eis-Kristall',
    badge: '❄️ Frost',
    category: 'elements',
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
    id: 'aurora',
    label: 'Polarlicht',
    badge: '🌈 Aurora',
    category: 'elements',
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
    id: 'sakura_petals',
    label: 'Blüten-Sturm',
    badge: '🌸 Natur',
    category: 'elements',
    description: 'Schwebende, leicht taumelnde Blütenblätter bzw. Kristall-Partikel rundum.',
    defaultColor: '#EC4899',
    defaultSecondary: '#FCE7F3',
    palettes: [
      { name: 'Kirschblüte', color: '#EC4899', secondary: '#FCE7F3' },
      { name: 'Herbstgold', color: '#D97706', secondary: '#FEF08A' },
      { name: 'Phoenix-Glut', color: '#EF4444', secondary: '#FDE047' },
      { name: 'Eis-Kristalle', color: '#38BDF8', secondary: '#E0F2FE' },
    ],
  },
  {
    id: 'solar_eclipse',
    label: 'Sonnenfinsternis',
    badge: '🌑 Korona',
    category: 'elements',
    description: 'Strahlende Sonnen-Korona mit rotierenden Strahlen & Diamantring-Blitz.',
    defaultColor: '#F59E0B',
    defaultSecondary: '#FFFFFF',
    palettes: [
      { name: 'Totale Korona', color: '#F59E0B', secondary: '#FFFBEB' },
      { name: 'Blutmond', color: '#DC2626', secondary: '#FCA5A5' },
      { name: 'Blaue Sonne', color: '#0284C7', secondary: '#E0F2FE' },
      { name: 'Gift-Sonne', color: '#84CC16', secondary: '#ECFCCB' },
    ],
  },
  // === SCI-FI & CODE ===
  {
    id: 'matrix',
    label: 'Binärcode-Regen',
    badge: '01 Binär',
    category: 'scifi',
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
    id: 'black_hole',
    label: 'Schwarzes Loch',
    badge: '🕳️ Space',
    category: 'scifi',
    description: 'Gekippte, glühende Akkretionsscheibe mit gravitationsgebeugtem Lichtring.',
    defaultColor: '#F97316',
    defaultSecondary: '#A855F7',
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
    badge: '🌀 Warp',
    category: 'scifi',
    description: 'Zwei gegenläufig rotierende Energie-Strudel mit Funken wie ein Sprungtor.',
    defaultColor: '#F97316',
    defaultSecondary: '#38BDF8',
    palettes: [
      { name: 'Magie-Portal', color: '#F97316', secondary: '#FDE047' },
      { name: 'Warp-Blau', color: '#2563EB', secondary: '#67E8F9' },
      { name: 'Rift-Violett', color: '#9333EA', secondary: '#F472B6' },
      { name: 'Emerald-Gate', color: '#10B981', secondary: '#A3E635' },
    ],
  },
  {
    id: 'cyber_hex',
    label: 'Hex-Kraftfeld',
    badge: '⬡ Schild',
    category: 'scifi',
    description: 'Sci-Fi-Wabenschild mit rotierendem Segment-Rahmen & wandernder Scan-Welle.',
    defaultColor: '#0EA5E9',
    defaultSecondary: '#22D3EE',
    palettes: [
      { name: 'Starship-Blau', color: '#0EA5E9', secondary: '#67E8F9' },
      { name: 'Taktik-Grün', color: '#10B981', secondary: '#6EE7B7' },
      { name: 'Deflector-Gold', color: '#F59E0B', secondary: '#FDE68A' },
      { name: 'Schild-Rot', color: '#F43F5E', secondary: '#FDA4AF' },
    ],
  },
  {
    id: 'cyber_radar',
    label: 'Cyber-Radar',
    badge: '🎯 HUD',
    category: 'scifi',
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
    id: 'galaxy_orbit',
    label: 'Galaxie-Orbit',
    badge: '🌌 Orbit',
    category: 'scifi',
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
    id: 'neon_pulse',
    label: 'Neon-Herzschlag',
    badge: '💓 Pulse',
    category: 'scifi',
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
    label: 'Standard',
    badge: 'Schlicht',
    description: 'Klassischer Farbverlauf in deiner Rollenfarbe.',
  },
  {
    id: 'unicorn_magic',
    label: 'Einhorn-Magie',
    badge: '🦄 NEU',
    isNew: true,
    description: 'Pastell-Regenbogen-Nebel mit funkelnden Sternen & Einhorn-Glitzerstaub.',
  },
  {
    id: 'golden_horseshoes',
    label: 'Glücks-Hufeisen',
    badge: '🧲 NEU',
    isNew: true,
    description: 'Schwebende goldene Hufeisen & warme Stall-Lichter.',
  },
  {
    id: 'horse_meadow',
    label: 'Galopp-Abendrot',
    badge: '🐎 NEU',
    isNew: true,
    description: 'Goldener Sonnenuntergang über der Koppel mit fliegenden Glühwürmchen.',
  },
  {
    id: 'binary_rain',
    label: 'Binär-Regen',
    badge: '01 Regen',
    description: '18 dichte, fallende Kolonnen aus reinen 0- und 1-Zahlen.',
  },
  {
    id: 'rune_magic',
    label: 'Runen-Himmel',
    badge: 'ᛟ Runen',
    description: 'Rotierendes großes Runen-Siegel mit aufsteigenden Runen.',
  },
  {
    id: 'fire_embers',
    label: 'Feuerwand',
    badge: '🔥 Feuer',
    description: 'Lodernde Flammen am unteren Rand mit aufsteigenden Glutfunken.',
  },
  {
    id: 'thunder_storm',
    label: 'Gewitter',
    badge: '⚡ Sturm',
    description: 'Sturmhimmel mit Wetterleuchten und echten Gabel-Blitzen.',
  },
  {
    id: 'starfield',
    label: 'Sternenhimmel',
    badge: '✨ Space',
    description: 'Tiefer Weltraum mit funkelnden Sternen & leuchtendem Nebel.',
  },
  {
    id: 'aurora_waves',
    label: 'Polarlicht',
    badge: '🌌 Aurora',
    description: 'Weiche, langsam über den Himmel gleitende Nordlicht-Bänder.',
  },
  {
    id: 'cyber_grid',
    label: 'Synth-Gitter',
    badge: '🛣️ Grid',
    description: 'Perspektivisches Neon-Gitter mit Horizont-Sonne.',
  },
  {
    id: 'matrix_pulse',
    label: 'Schaltkreis',
    badge: '🔌 Circuit',
    description: 'Digitales Leiterbahn-Netz mit wandernden Lichtimpulsen.',
  },
  {
    id: 'hex_shield',
    label: 'Hex-Schild',
    badge: '⬡ Shield',
    description: 'Leuchtende Waben-Struktur mit Schutzschild-Welle.',
  },
];

export const STATUS_LIGHT_OPTIONS: Array<{
  id: StatusLightEffectType;
  label: string;
  desc: string;
}> = [
  { id: 'solid', label: 'Standard (Ruhig)', desc: 'Klassische ruhige Status-LED' },
  { id: 'blink', label: 'Blinkende LED', desc: 'Deutlich blinkende Kontrollleuchte' },
  { id: 'pulse', label: 'Sanftes Atmen', desc: 'Weich auf- und abglühender Halo' },
  { id: 'ping', label: 'Radar-Ping', desc: 'Sichtbare Signalwellen wie ein Funkfeuer' },
  { id: 'strobe', label: 'Doppel-Blitz', desc: 'Schneller Doppel-Impuls (Strobe)' },
  { id: 'rainbow', label: 'RGB-Regenbogen', desc: 'Durchlaufende Regenbogen-LED' },
];

export const NAME_EFFECT_OPTIONS: Array<{
  id: NameStyleEffectType;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: 'Normal', desc: 'Standard-Textfarbe' },
  { id: 'glow', label: 'Neon-Glow', desc: 'Leuchtender Schatten in Effekt-Farbe' },
  { id: 'gradient', label: 'Farbverlauf', desc: 'Fließender Verlauf über dem Namen' },
];

export const INTENSITY_OPTIONS: Array<{
  id: AvatarEffectIntensity;
  label: string;
}> = [
  { id: 'subtle', label: 'Dezent' },
  { id: 'normal', label: 'Normal' },
  { id: 'intense', label: 'Stark' },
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
