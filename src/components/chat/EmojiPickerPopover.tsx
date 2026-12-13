'use client';

import React, { useState } from 'react';

const EMOJI_GROUPS: Array<{ id: string; label: string; icon: string; items: string[] }> = [
  {
    id: 'popular',
    label: 'Beliebt',
    icon: '⭐',
    items: ['😀', '😂', '😊', '😍', '🥳', '😎', '🤔', '😅', '🙌', '👍', '👎', '👏', '🔥', '❤️', '💯', '🎉', '✅', '❌', '⚡', '🚀'],
  },
  {
    id: 'faces',
    label: 'Gesichter',
    icon: '😀',
    items: ['😀', '😃', '😄', '😁', '😆', '🤣', '😉', '🙂', '🥰', '😘', '🤩', '😏', '😮', '😲', '😳', '🥺', '😢', '😭', '😤', '🤯', '😴', '🤗', '🤭', '🫡'],
  },
  {
    id: 'work',
    label: 'Arbeit',
    icon: '💼',
    items: ['💼', '📁', '📄', '📊', '📈', '📅', '🗓️', '📌', '📎', '✏️', '💻', '🖥️', '📱', '☕', '⏰', '🔔', '🔒', '🔑', '🛠️', '⚙️', '💡', '🎯', '🏆', '📣'],
  },
  {
    id: 'hands',
    label: 'Gesten',
    icon: '👍',
    items: ['👍', '👎', '👌', '✌️', '🤞', '🤝', '🙏', '💪', '👋', '👏', '🫶', '☝️', '👉', '👇', '✍️', '🫡'],
  },
  {
    id: 'symbols',
    label: 'Symbole',
    icon: '✅',
    items: ['✅', '❌', '⚠️', 'ℹ️', '❓', '❗', '⭐', '🌟', '🔥', '❤️', '💙', '💚', '💛', '💜', '🎉', '🎊', '🎵', '🎬', '☀️', '🌧️'],
  },
];

export function EmojiPickerPopover({
  onSelect,
  onClose,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const [groupId, setGroupId] = useState<string>('popular');
  const activeGroup = EMOJI_GROUPS.find((g) => g.id === groupId) || EMOJI_GROUPS[0];

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute bottom-12 left-0 w-72 rounded-xl bg-[#EDEDED] dark:bg-[#2B2B2B] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden z-50">
        <div className="flex items-center justify-between px-2 py-1.5 bg-[#DFDFDF] dark:bg-[#222222] border-b border-[#C0C0C0] dark:border-[#404040]">
          {EMOJI_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupId(g.id)}
              title={g.label}
              className={`px-2 py-1 rounded-md text-sm transition ${
                g.id === groupId
                  ? 'bg-[#1473e6] text-white'
                  : 'hover:bg-[#CCCCCC] dark:hover:bg-[#3A3A3A]'
              }`}
            >
              {g.icon}
            </button>
          ))}
        </div>
        <div className="p-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#969696] px-1 mb-1.5">
            {activeGroup.label}
          </div>
          <div className="grid grid-cols-8 gap-1 max-h-44 overflow-y-auto">
            {activeGroup.items.map((emoji, i) => (
              <button
                key={`${emoji}_${i}`}
                type="button"
                onClick={() => onSelect(emoji)}
                className="h-8 w-8 rounded-lg hover:bg-[#D4D4D4] dark:hover:bg-[#3E3E3E] flex items-center justify-center text-lg transition"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
