import { UserFontSize } from '@/types';

export interface FontPreset {
  id: string;
  label: string;
  desc: string;
  sample: string;
  cssFamily: string;
}

export const EMOJI_FALLBACK_STACK =
  '"Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"';

export const USER_FONT_PRESETS: FontPreset[] = [
  {
    id: 'system',
    label: 'Standard (Modern)',
    desc: 'Klare Standardschrift deines Geräts',
    sample: 'Ponyfest am Samstag 🐴',
    cssFamily: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, ${EMOJI_FALLBACK_STACK}, sans-serif`,
  },
  {
    id: 'readable',
    label: 'Besonders gut lesbar',
    desc: 'Breite, sehr deutliche Buchstaben (Verdana / Tahoma)',
    sample: 'Ponyfest am Samstag 🐴',
    cssFamily: `Verdana, Geneva, Tahoma, ${EMOJI_FALLBACK_STACK}, sans-serif`,
  },
  {
    id: 'friendly',
    label: 'Weich & Freundlich',
    desc: 'Angenehme, leicht abgerundete Schrift',
    sample: 'Ponyfest am Samstag 🐴',
    cssFamily: `"Trebuchet MS", "Segoe UI", "SF Pro Rounded", Candara, ${EMOJI_FALLBACK_STACK}, sans-serif`,
  },
  {
    id: 'comic',
    label: 'Locker & Kinderfreundlich',
    desc: 'Verspielte Handschrift-Optik (beliebt bei Kindern)',
    sample: 'Ponyfest am Samstag 🐴',
    cssFamily: `"Comic Sans MS", "Chalkboard SE", "Marker Felt", "Trebuchet MS", ${EMOJI_FALLBACK_STACK}, cursive, sans-serif`,
  },
  {
    id: 'classic',
    label: 'Klassisch (Buchschrift)',
    desc: 'Elegante Serifenschrift wie im Buch (Georgia)',
    sample: 'Ponyfest am Samstag 🐴',
    cssFamily: `Georgia, Cambria, "Times New Roman", Times, ${EMOJI_FALLBACK_STACK}, serif`,
  },
  {
    id: 'mono',
    label: 'Schreibmaschine',
    desc: 'Gleichmäßig breite Buchstaben (Monospace)',
    sample: 'Ponyfest am Samstag 🐴',
    cssFamily: `ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", ${EMOJI_FALLBACK_STACK}, monospace`,
  },
];

export const USER_FONT_SIZES: Array<{
  id: UserFontSize;
  label: string;
  pxHint: string;
}> = [
  { id: 'normal', label: 'Normal', pxHint: '16 px' },
  { id: 'large', label: 'Größer', pxHint: '17,5 px' },
  { id: 'xlarge', label: 'Sehr groß', pxHint: '19,5 px' },
];

export function resolveFontCssFamily(fontId?: string | null): {
  cssFamily: string;
  cloudFontFile: string | null;
  cloudFaceName: string | null;
} {
  const clean = (fontId || 'system').trim();
  if (clean.startsWith('cloud:') && clean.length > 6) {
    const filename = clean.slice(6);
    const safeFace = `HRCloudUserFont_${filename.replace(/[^a-zA-Z0-9]/g, '_')}`;
    return {
      cssFamily: `"${safeFace}", ui-sans-serif, system-ui, ${EMOJI_FALLBACK_STACK}, sans-serif`,
      cloudFontFile: filename,
      cloudFaceName: safeFace,
    };
  }
  const preset = USER_FONT_PRESETS.find((p) => p.id === clean) || USER_FONT_PRESETS[0];
  return {
    cssFamily: preset.cssFamily,
    cloudFontFile: null,
    cloudFaceName: null,
  };
}

export function applyUserTypography(
  fontFamily?: string | null,
  fontSize?: UserFontSize | null
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { cssFamily, cloudFontFile, cloudFaceName } = resolveFontCssFamily(fontFamily);

  // Falls eine hochgeladene Cloud-Schrift gewaehlt wurde, @font-face dynamisch einbinden
  const styleId = 'hr-user-cloud-font-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (cloudFontFile && cloudFaceName) {
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const url = `/api/fonts/${encodeURIComponent(cloudFontFile)}`;
    styleEl.textContent = `@font-face { font-family: "${cloudFaceName}"; src: url("${url}"); font-display: swap; }`;
  } else if (styleEl) {
    styleEl.textContent = '';
  }

  root.style.setProperty('--hr-user-font', cssFamily);

  const size: UserFontSize =
    fontSize === 'large' || fontSize === 'xlarge' ? fontSize : 'normal';
  root.classList.toggle('hr-font-large', size === 'large');
  root.classList.toggle('hr-font-xlarge', size === 'xlarge');
  root.classList.toggle('hr-large-text', size === 'xlarge');
}
