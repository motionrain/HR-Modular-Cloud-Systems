/**
 * Original Discord-Emojis (Twemoji CC-BY 4.0 Vektor-SVGs).
 * Wandelt jede Unicode-Emoji-Sequenz exakt in den Twemoji-Dateinamen um
 * (inkl. ZWJ-Kombis, Hauttoenen, Flaggen und Keycaps).
 */

export const TWEMOJI_SVG_BASE =
  'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg';

// Erkennt vollstaendige Emoji-Sequenzen inkl. Keycaps (#️⃣, 1️⃣), Flaggen, Hauttoenen & ZWJ
export const DISCORD_EMOJI_REGEX =
  /((?:[#*0-9]\uFE0F?\u20E3)|(?:\p{Regional_Indicator}{2})|(?:\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?)*))/gu;

export function emojiToTwemojiCodepoint(emoji: string): string {
  const hasZwj = emoji.includes('\u200D');
  const codepoints: string[] = [];
  for (const ch of Array.from(emoji)) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    // Twemoji laesst Variation Selector-16 (fe0f) weg, ausser wenn ZWJ (200d) vorhanden ist
    if (cp === 0xfe0f && !hasZwj) continue;
    codepoints.push(cp.toString(16));
  }
  return codepoints.join('-');
}

export function getTwemojiSvgUrl(emoji: string): string | null {
  const clean = (emoji || '').trim();
  if (!clean) return null;
  const codepoint = emojiToTwemojiCodepoint(clean);
  if (!codepoint) return null;
  return `${TWEMOJI_SVG_BASE}/${codepoint}.svg`;
}
