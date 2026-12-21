'use client';

import React, { useState } from 'react';
import { DISCORD_EMOJI_REGEX, getTwemojiSvgUrl } from '@/lib/twemoji';

export interface DiscordEmojiProps {
  emoji: string;
  className?: string;
  title?: string;
}

/**
 * Rendert ein Emoji als originales Discord-Twemoji-SVG (mit automatischem Fallback
 * auf natives Unicode-Emoji, falls das Geraet komplett offline ist).
 */
export function DiscordEmoji({
  emoji,
  className = 'h-[1.3em] w-[1.3em]',
  title,
}: DiscordEmojiProps) {
  const [failed, setFailed] = useState(false);
  const url = getTwemojiSvgUrl(emoji);

  if (!url || failed) {
    return (
      <span
        className="hr-emoji inline-block leading-none align-middle"
        title={title}
      >
        {emoji}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={emoji}
      title={title}
      draggable={false}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`inline-block align-[-0.18em] select-text object-contain ${className}`}
    />
  );
}

/**
 * Zerlegt einen beliebigen Text und ersetzt alle Unicode-Emojis durch crisp Discord-Twemojis.
 */
export function renderTextWithDiscordEmojis(
  text: string,
  keyPrefix: string,
  sizeClass = 'h-[1.35em] w-[1.35em] mx-[0.06em]'
): React.ReactNode[] {
  const pieces = text.split(DISCORD_EMOJI_REGEX);
  if (pieces.length <= 1) return [text];
  return pieces.map((part, idx) => {
    if (!part) return null;
    if (idx % 2 === 1) {
      return (
        <DiscordEmoji
          key={`${keyPrefix}_tw_${idx}`}
          emoji={part}
          className={sizeClass}
        />
      );
    }
    return <React.Fragment key={`${keyPrefix}_tx_${idx}`}>{part}</React.Fragment>;
  });
}
