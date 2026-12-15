export interface BuiltinAnimatedSticker {
  id: string;
  title: string;
  category: string;
  tags: string[];
  bgFrom: string;
  bgTo: string;
  accent: string;
  emoji: string;
  secondaryEmoji?: string;
  caption: string;
  anim: 'bounce' | 'pulse' | 'wiggle' | 'gallop' | 'float' | 'sparkle' | 'spin-pop';
}

export const BUILTIN_ANIMATED_STICKERS: BuiltinAnimatedSticker[] = [
  {
    id: 'pony-galopp',
    title: 'Pony Galopp!',
    category: 'Pferde',
    tags: ['pony', 'pferd', 'galopp', 'reiten', 'stall', 'los', 'happy'],
    bgFrom: '#1d4ed8',
    bgTo: '#0284c7',
    accent: '#93c5fd',
    emoji: '🐴',
    secondaryEmoji: '💨',
    caption: 'Auf geht’s in den Stall!',
    anim: 'gallop',
  },
  {
    id: 'karotte-leckerli',
    title: 'Karotte & Leckerli',
    category: 'Pferde',
    tags: ['karotte', 'futter', 'leckerli', 'pony', 'pferd', 'essen', 'lotti'],
    bgFrom: '#c2410c',
    bgTo: '#ea580c',
    accent: '#fed7aa',
    emoji: '🥕',
    secondaryEmoji: '🐴',
    caption: 'Zeit für Leckerli!',
    anim: 'wiggle',
  },
  {
    id: 'einhorn-magie',
    title: 'Pony Magie',
    category: 'Pferde',
    tags: ['einhorn', 'pony', 'magie', 'glitzer', 'super', 'kinder', 'suess'],
    bgFrom: '#7c3aed',
    bgTo: '#db2777',
    accent: '#f5d0fe',
    emoji: '🦄',
    secondaryEmoji: '✨',
    caption: 'Einfach magisch!',
    anim: 'sparkle',
  },
  {
    id: 'super-gemacht',
    title: 'Super gemacht!',
    category: 'Lob',
    tags: ['super', 'toll', 'daumen', 'top', 'klasse', 'erledigt', 'ok', 'ja'],
    bgFrom: '#047857',
    bgTo: '#059669',
    accent: '#a7f3d0',
    emoji: '👍',
    secondaryEmoji: '⭐',
    caption: 'Super gemacht!',
    anim: 'bounce',
  },
  {
    id: 'applaus-bravo',
    title: 'Bravo & Applaus',
    category: 'Lob',
    tags: ['applaus', 'bravo', 'klatschen', 'danke', 'gewonnen', 'pokal'],
    bgFrom: '#b45309',
    bgTo: '#d97706',
    accent: '#fde68a',
    emoji: '👏',
    secondaryEmoji: '🏆',
    caption: 'Bravo!',
    anim: 'pulse',
  },
  {
    id: 'lachen-haha',
    title: 'Haha! Lachflash',
    category: 'Lachen',
    tags: ['haha', 'lachen', 'lol', 'lustig', 'witzig', 'rofl', 'funny'],
    bgFrom: '#ca8a04',
    bgTo: '#f59e0b',
    accent: '#fef08a',
    emoji: '😂',
    secondaryEmoji: '🤣',
    caption: 'Hahaha!',
    anim: 'wiggle',
  },
  {
    id: 'party-zeit',
    title: 'Party & Konfetti',
    category: 'Party',
    tags: ['party', 'fest', 'ponyfest', 'feiern', 'konfetti', 'geburtstag', 'yay'],
    bgFrom: '#9333ea',
    bgTo: '#ec4899',
    accent: '#fbcfe8',
    emoji: '🥳',
    secondaryEmoji: '🎉',
    caption: 'Party-Zeit!',
    anim: 'bounce',
  },
  {
    id: 'herz-danke',
    title: 'Vielen Dank!',
    category: 'Liebe',
    tags: ['danke', 'herz', 'liebe', 'dankbar', 'vertretung', 'nett', 'freund'],
    bgFrom: '#be123c',
    bgTo: '#e11d48',
    accent: '#fecdd3',
    emoji: '❤️',
    secondaryEmoji: '🙏',
    caption: 'Vielen Dank!',
    anim: 'pulse',
  },
  {
    id: 'umarmung',
    title: 'Drück dich!',
    category: 'Liebe',
    tags: ['umarmung', 'hug', 'lieb', 'freundschaft', 'suess', 'danke'],
    bgFrom: '#db2777',
    bgTo: '#f43f5e',
    accent: '#fbcfe8',
    emoji: '🤗',
    secondaryEmoji: '💕',
    caption: 'Drück dich!',
    anim: 'float',
  },
  {
    id: 'gute-besserung',
    title: 'Gute Besserung',
    category: 'Team',
    tags: ['krank', 'gute besserung', 'gesund', 'blumen', 'abwesend', 'genesung'],
    bgFrom: '#0f766e',
    bgTo: '#14b8a6',
    accent: '#99f6e4',
    emoji: '💐',
    secondaryEmoji: '💚',
    caption: 'Gute Besserung!',
    anim: 'float',
  },
  {
    id: 'hallo-winken',
    title: 'Hallo zusammen!',
    category: 'Team',
    tags: ['hallo', 'hi', 'hey', 'moin', 'servus', 'winken', 'guten morgen'],
    bgFrom: '#2563eb',
    bgTo: '#3b82f6',
    accent: '#bfdbfe',
    emoji: '👋',
    secondaryEmoji: '😊',
    caption: 'Hallo zusammen!',
    anim: 'wiggle',
  },
  {
    id: 'tschues-bis-bald',
    title: 'Bis bald!',
    category: 'Team',
    tags: ['tschuess', 'bye', 'bis bald', 'ciao', 'gute nacht', 'abend'],
    bgFrom: '#334155',
    bgTo: '#475569',
    accent: '#cbd5e1',
    emoji: '✨',
    secondaryEmoji: '👋',
    caption: 'Bis bald!',
    anim: 'float',
  },
  {
    id: 'feuer-mega',
    title: 'Mega stark!',
    category: 'Reaktion',
    tags: ['feuer', 'mega', 'krass', 'stark', 'fire', 'cool', 'wow'],
    bgFrom: '#b91c1c',
    bgTo: '#ea580c',
    accent: '#fed7aa',
    emoji: '🔥',
    secondaryEmoji: '💯',
    caption: 'Mega stark!',
    anim: 'pulse',
  },
  {
    id: 'wow-staunen',
    title: 'OMG / Wow!',
    category: 'Reaktion',
    tags: ['wow', 'omg', 'krass', 'staunen', 'sterne', 'toll', 'beeindruckt'],
    bgFrom: '#4f46e5',
    bgTo: '#7c3aed',
    accent: '#c7d2fe',
    emoji: '🤩',
    secondaryEmoji: '🌟',
    caption: 'Einfach WOW!',
    anim: 'sparkle',
  },
  {
    id: 'cool-sonnenbrille',
    title: 'Läuft bei uns!',
    category: 'Reaktion',
    tags: ['cool', 'sonnenbrille', 'laeuft', 'entspannt', 'chill', 'boss'],
    bgFrom: '#0369a1',
    bgTo: '#0ea5e9',
    accent: '#bae6fd',
    emoji: '😎',
    secondaryEmoji: '✌️',
    caption: 'Läuft bei uns!',
    anim: 'float',
  },
  {
    id: 'nachdenken-hmm',
    title: 'Hmm... gute Frage',
    category: 'Reaktion',
    tags: ['denken', 'hmm', 'frage', 'gruebeln', 'idee', 'was', 'wie'],
    bgFrom: '#475569',
    bgTo: '#64748b',
    accent: '#e2e8f0',
    emoji: '🤔',
    secondaryEmoji: '❓',
    caption: 'Gute Frage...',
    anim: 'wiggle',
  },
  {
    id: 'alles-erledigt',
    title: 'Erledigt!',
    category: 'Team',
    tags: ['erledigt', 'fertig', 'check', 'ok', 'doku', 'gemistet', 'sauber'],
    bgFrom: '#15803d',
    bgTo: '#16a34a',
    accent: '#bbf7d0',
    emoji: '✅',
    secondaryEmoji: '✨',
    caption: 'Alles erledigt!',
    anim: 'bounce',
  },
  {
    id: 'kaffee-pause',
    title: 'Kaffee-Pause',
    category: 'Team',
    tags: ['kaffee', 'pause', 'morgen', 'tee', 'wach', 'muede', 'chill'],
    bgFrom: '#78350f',
    bgTo: '#92400e',
    accent: '#fde68a',
    emoji: '☕',
    secondaryEmoji: '🥐',
    caption: 'Kurze Pause!',
    anim: 'float',
  },
  {
    id: 'sonne-ausritt',
    title: 'Perfektes Ausritt-Wetter',
    category: 'Pferde',
    tags: ['sonne', 'wetter', 'ausritt', 'sommer', 'draussen', 'weide'],
    bgFrom: '#d97706',
    bgTo: '#eab308',
    accent: '#fef08a',
    emoji: '☀️',
    secondaryEmoji: '🏇',
    caption: 'Ausritt-Wetter!',
    anim: 'sparkle',
  },
  {
    id: 'regen-wetter',
    title: 'Regen-Tag im Stall',
    category: 'Pferde',
    tags: ['regen', 'wetter', 'nass', 'sturm', 'halle', 'schirm'],
    bgFrom: '#1e3a8a',
    bgTo: '#2563eb',
    accent: '#bfdbfe',
    emoji: '🌧️',
    secondaryEmoji: '☔',
    caption: 'Heute lieber Halle!',
    anim: 'float',
  },
  {
    id: 'muede-gute-nacht',
    title: 'Gute Nacht!',
    category: 'Reaktion',
    tags: ['muede', 'schlafen', 'nacht', 'gute nacht', 'bett', 'zzz'],
    bgFrom: '#1e1b4b',
    bgTo: '#312e81',
    accent: '#c7d2fe',
    emoji: '😴',
    secondaryEmoji: '🌙',
    caption: 'Gute Nacht!',
    anim: 'float',
  },
  {
    id: 'achtung-wichtig',
    title: 'Wichtige Info!',
    category: 'Team',
    tags: ['achtung', 'wichtig', 'info', 'warnung', 'bitte lesen', 'notfall'],
    bgFrom: '#b45309',
    bgTo: '#dc2626',
    accent: '#fecaca',
    emoji: '⚠️',
    secondaryEmoji: '📣',
    caption: 'Bitte beachten!',
    anim: 'pulse',
  },
  {
    id: 'ich-komme',
    title: 'Bin unterwegs!',
    category: 'Team',
    tags: ['unterwegs', 'komme', 'gleich da', 'eilig', 'auto', 'fahrrad'],
    bgFrom: '#0e7490',
    bgTo: '#0284c7',
    accent: '#a5f3fc',
    emoji: '🏃',
    secondaryEmoji: '💨',
    caption: 'Bin gleich da!',
    anim: 'gallop',
  },
  {
    id: 'herzen-pony',
    title: 'Pony-Liebe',
    category: 'Pferde',
    tags: ['pony', 'liebe', 'herz', 'lotti', 'hummel', 'gusti', 'bella', 'murmel'],
    bgFrom: '#9d174d',
    bgTo: '#db2777',
    accent: '#fbcfe8',
    emoji: '🐴',
    secondaryEmoji: '💖',
    caption: 'Pony-Liebe!',
    anim: 'pulse',
  },
];

export const GIF_QUICK_CATEGORIES = [
  { id: 'all', label: 'Beliebt', query: '' },
  { id: 'pferde', label: '🐴 Pferde', query: 'pony' },
  { id: 'lachen', label: '😂 Lachen', query: 'lachen' },
  { id: 'danke', label: '❤️ Danke', query: 'danke' },
  { id: 'party', label: '🥳 Party', query: 'party' },
  { id: 'lob', label: '👍 Top', query: 'super' },
  { id: 'team', label: '💐 Team', query: 'team' },
];

export function renderAnimatedStickerSvg(sticker: BuiltinAnimatedSticker): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const keyframes: Record<BuiltinAnimatedSticker['anim'], string> = {
    bounce:
      '@keyframes m{0%,100%{transform:translateY(0) scale(1)}40%{transform:translateY(-14px) scale(1.1)}65%{transform:translateY(2px) scale(0.96)}}',
    pulse:
      '@keyframes m{0%,100%{transform:scale(1)}50%{transform:scale(1.18)}}',
    wiggle:
      '@keyframes m{0%,100%{transform:rotate(0deg)}25%{transform:rotate(-13deg) scale(1.06)}75%{transform:rotate(13deg) scale(1.06)}}',
    gallop:
      '@keyframes m{0%,100%{transform:translate(0,0) rotate(-3deg)}30%{transform:translate(10px,-10px) rotate(5deg)}65%{transform:translate(-6px,-4px) rotate(-5deg)}}',
    float:
      '@keyframes m{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}',
    sparkle:
      '@keyframes m{0%,100%{transform:scale(1) rotate(0deg)}50%{transform:scale(1.16) rotate(8deg)}}',
    'spin-pop':
      '@keyframes m{0%,100%{transform:scale(1) rotate(0deg)}50%{transform:scale(1.14) rotate(12deg)}}',
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${sticker.bgFrom}"/>
      <stop offset="100%" stop-color="${sticker.bgTo}"/>
    </linearGradient>
    <style>
      ${keyframes[sticker.anim]}
      @keyframes s2 { 0%,100%{opacity:.55;transform:translateY(0) scale(.92)} 50%{opacity:1;transform:translateY(-8px) scale(1.15)} }
      @keyframes dot { 0%,100%{opacity:.2;r:3} 50%{opacity:.75;r:5} }
      .main { transform-box: fill-box; transform-origin: center; animation: m 1.35s ease-in-out infinite; }
      .sec { transform-box: fill-box; transform-origin: center; animation: s2 1.6s ease-in-out infinite; }
      .p1 { animation: dot 1.9s ease-in-out infinite; }
      .p2 { animation: dot 2.3s ease-in-out 0.6s infinite; }
      .p3 { animation: dot 2.1s ease-in-out 1.1s infinite; }
      .lbl { font-family: 'Segoe UI', system-ui, -apple-system, Arial, sans-serif; font-weight: 800; font-size: 18px; fill: #ffffff; }
      .badge { font-family: 'Segoe UI', system-ui, Arial, sans-serif; font-weight: 800; font-size: 10px; fill: #ffffff; opacity: 0.82; letter-spacing: 0.08em; }
    </style>
  </defs>
  <rect width="320" height="180" rx="18" fill="url(#bg)"/>
  <circle cx="42" cy="36" r="4" fill="${sticker.accent}" class="p1"/>
  <circle cx="278" cy="44" r="4" fill="${sticker.accent}" class="p2"/>
  <circle cx="262" cy="138" r="3" fill="${sticker.accent}" class="p3"/>
  <circle cx="58" cy="132" r="3" fill="${sticker.accent}" class="p2"/>
  <rect x="268" y="12" width="38" height="18" rx="9" fill="#000000" fill-opacity="0.28"/>
  <text x="287" y="24.5" text-anchor="middle" class="badge">GIF</text>
  <g class="main">
    <text x="155" y="102" text-anchor="middle" font-size="66">${sticker.emoji}</text>
  </g>
  ${
    sticker.secondaryEmoji
      ? `<g class="sec"><text x="222" y="70" text-anchor="middle" font-size="30">${sticker.secondaryEmoji}</text></g>`
      : ''
  }
  <rect x="24" y="130" width="272" height="34" rx="12" fill="#000000" fill-opacity="0.26"/>
  <text x="160" y="153" text-anchor="middle" class="lbl">${esc(sticker.caption)}</text>
</svg>`;
}
