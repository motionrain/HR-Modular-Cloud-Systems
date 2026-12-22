'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { DISCORD_EMOJI_REGEX, getTwemojiSvgUrl } from '@/lib/twemoji';

export interface DiscordChatComposerHandle {
  focus: () => void;
  blur: () => void;
  insertText: (text: string, options?: { focus?: boolean }) => void;
  deleteBackward: () => void;
}

export interface DiscordChatComposerInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit?: () => void;
  onArrowUpWhenEmpty?: () => void;
  onEscape?: () => void;
  onFocus?: () => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  maxHeightClass?: string;
}

function createEmojiImgElement(emoji: string): HTMLImageElement {
  const img = document.createElement('img');
  const url = getTwemojiSvgUrl(emoji);
  img.src = url || '';
  img.alt = emoji;
  img.setAttribute('data-emoji', emoji);
  img.draggable = false;
  img.className =
    'inline-block h-[1.32em] w-[1.32em] align-[-0.22em] mx-[0.04em] select-none object-contain';
  img.onerror = () => {
    const fallback = document.createTextNode(emoji);
    img.replaceWith(fallback);
  };
  return img;
}

function appendTextWithTwemojis(parent: Node, text: string) {
  const lines = text.split('\n');
  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      parent.appendChild(document.createElement('br'));
    }
    if (!line) return;
    const pieces = line.split(DISCORD_EMOJI_REGEX);
    pieces.forEach((part, idx) => {
      if (!part) return;
      if (idx % 2 === 1 && getTwemojiSvgUrl(part)) {
        parent.appendChild(createEmojiImgElement(part));
      } else {
        parent.appendChild(document.createTextNode(part));
      }
    });
  });
}

function serializeEditorDom(root: HTMLElement): string {
  let out = '';

  const walk = (node: Node, isFirstChild: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent || '').replace(/\u200B/g, '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName;

    if (tag === 'IMG') {
      const em = el.getAttribute('data-emoji') || el.getAttribute('alt') || '';
      out += em;
      return;
    }
    if (tag === 'BR') {
      out += '\n';
      return;
    }

    const isBlock = tag === 'DIV' || tag === 'P';
    if (isBlock && !isFirstChild && out.length > 0 && !out.endsWith('\n')) {
      out += '\n';
    }
    const children = Array.from(el.childNodes);
    children.forEach((child, idx) => walk(child, idx === 0));
  };

  const topChildren = Array.from(root.childNodes);
  topChildren.forEach((child, idx) => walk(child, idx === 0));

  // Browser haengt im contentEditable am Ende oft ein einzelnes Hilfs-<br> an
  if (out === '\n') return '';
  if (out.endsWith('\n') && root.lastChild && (root.lastChild as HTMLElement).tagName === 'BR') {
    // Nur entfernen, wenn es das automatisch erzeugte leere Abschluss-BR ist
    const prev = root.lastChild.previousSibling;
    if (!prev || (prev as HTMLElement).tagName !== 'BR') {
      out = out.slice(0, -1);
    }
  }
  return out;
}

function placeCaretAtEnd(el: HTMLElement) {
  try {
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {
    // ignorieren
  }
}

/**
 * Ersetzt eventuell vom Betriebssystem-Emoji-Picker (z. B. Win+.) getippte Unicode-Emojis
 * direkt im aktiven Text-Knoten durch Twemoji-SVGs, ohne die Cursor-Position zu verlieren.
 */
function upgradeRawEmojisInDom(root: HTMLElement) {
  const sel = window.getSelection();
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cur: Node | null;
  while ((cur = walker.nextNode())) {
    const txt = cur.textContent || '';
    DISCORD_EMOJI_REGEX.lastIndex = 0;
    if (DISCORD_EMOJI_REGEX.test(txt)) {
      textNodes.push(cur as Text);
    }
  }
  if (textNodes.length === 0) return;

  let caretNodeToFocus: Node | null = null;
  for (const tNode of textNodes) {
    const parent = tNode.parentNode;
    if (!parent) continue;
    const isSelNode = Boolean(sel && sel.anchorNode === tNode);
    const txt = tNode.textContent || '';
    const pieces = txt.split(DISCORD_EMOJI_REGEX);
    const frag = document.createDocumentFragment();
    let lastInserted: Node | null = null;
    for (let idx = 0; idx < pieces.length; idx += 1) {
      const part = pieces[idx];
      if (!part) continue;
      if (idx % 2 === 1 && getTwemojiSvgUrl(part)) {
        lastInserted = createEmojiImgElement(part);
        frag.appendChild(lastInserted);
      } else {
        lastInserted = document.createTextNode(part);
        frag.appendChild(lastInserted);
      }
    }
    parent.replaceChild(frag, tNode);
    if (isSelNode && lastInserted) {
      caretNodeToFocus = lastInserted;
    }
  }

  if (caretNodeToFocus && sel) {
    try {
      const range = document.createRange();
      if (caretNodeToFocus.nodeType === Node.TEXT_NODE) {
        range.setStart(caretNodeToFocus, (caretNodeToFocus.textContent || '').length);
      } else {
        range.setStartAfter(caretNodeToFocus);
      }
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {
      placeCaretAtEnd(root);
    }
  }
}

export const DiscordChatComposerInput = forwardRef<
  DiscordChatComposerHandle,
  DiscordChatComposerInputProps
>(function DiscordChatComposerInput(
  {
    value,
    onChange,
    onSubmit,
    onArrowUpWhenEmpty,
    onEscape,
    onFocus,
    placeholder = '',
    disabled = false,
    autoFocus = false,
    className = '',
    maxHeightClass = 'max-h-[180px]',
  },
  ref
) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastSerializedRef = useRef<string>('');
  const savedRangeRef = useRef<Range | null>(null);
  const isComposingRef = useRef<boolean>(false);

  const saveSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const syncDomFromValue = useCallback((nextVal: string, keepFocusAtEnd = false) => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = '';
    if (nextVal) {
      appendTextWithTwemojis(el, nextVal);
    }
    lastSerializedRef.current = nextVal;
    if (keepFocusAtEnd) {
      placeCaretAtEnd(el);
      saveSelection();
    }
  }, [saveSelection]);

  // Externe Aenderungen von `value` (z. B. Leeren nach Senden oder @Mention) ins DOM spiegeln
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastSerializedRef.current) {
      const hadFocus = document.activeElement === el;
      syncDomFromValue(value, hadFocus);
    }
  }, [value, syncDomFromValue]);

  useEffect(() => {
    if (autoFocus && editorRef.current && !disabled) {
      editorRef.current.focus();
      placeCaretAtEnd(editorRef.current);
      saveSelection();
    }
  }, [autoFocus, disabled, saveSelection]);

  const insertTextAtCaret = useCallback(
    (rawText: string, shouldFocus = true) => {
      const el = editorRef.current;
      if (!el || disabled) return;
      if (shouldFocus) {
        el.focus();
      }

      const sel = window.getSelection();
      let range: Range | null = null;
      if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
        range = savedRangeRef.current.cloneRange();
      } else if (sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        range = sel.getRangeAt(0).cloneRange();
      } else {
        range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
      }

      range.deleteContents();
      const frag = document.createDocumentFragment();
      appendTextWithTwemojis(frag, rawText);
      const lastNode = frag.lastChild;
      range.insertNode(frag);

      if (lastNode) {
        const after = document.createRange();
        if (lastNode.nodeType === Node.TEXT_NODE) {
          after.setStart(lastNode, (lastNode.textContent || '').length);
        } else {
          after.setStartAfter(lastNode);
        }
        after.collapse(true);
        savedRangeRef.current = after.cloneRange();
        if (shouldFocus && sel) {
          sel.removeAllRanges();
          sel.addRange(after);
        }
      }

      const serialized = serializeEditorDom(el);
      lastSerializedRef.current = serialized;
      onChange(serialized);
    },
    [disabled, onChange]
  );

  const deleteBackwardAtCaret = useCallback(() => {
    const el = editorRef.current;
    if (!el || disabled) return;

    const currentText = serializeEditorDom(el);
    if (!currentText) return;

    // Emoji-sicheres Rueckwaertsloeschen (inkl. ZWJ-/Hautton-/Flaggen-Emojis) ohne Fokus-Wechsel
    DISCORD_EMOJI_REGEX.lastIndex = 0;
    const emojiMatches = currentText.match(DISCORD_EMOJI_REGEX);
    let nextText = '';
    if (emojiMatches && emojiMatches.length > 0) {
      const lastEmoji = emojiMatches[emojiMatches.length - 1];
      if (currentText.endsWith(lastEmoji)) {
        nextText = currentText.slice(0, currentText.length - lastEmoji.length);
      } else {
        const chars = Array.from(currentText);
        chars.pop();
        nextText = chars.join('');
      }
    } else {
      const chars = Array.from(currentText);
      chars.pop();
      nextText = chars.join('');
    }

    syncDomFromValue(nextText, false);
    const endRange = document.createRange();
    endRange.selectNodeContents(el);
    endRange.collapse(false);
    savedRangeRef.current = endRange;
    onChange(nextText);
  }, [disabled, onChange, syncDomFromValue]);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        const el = editorRef.current;
        if (!el || disabled) return;
        el.focus();
        if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(savedRangeRef.current);
          }
        } else {
          placeCaretAtEnd(el);
        }
      },
      blur: () => {
        const el = editorRef.current;
        if (!el) return;
        saveSelection();
        el.blur();
      },
      insertText: (text: string, options?: { focus?: boolean }) => {
        insertTextAtCaret(text, options?.focus !== false);
      },
      deleteBackward: () => {
        deleteBackwardAtCaret();
      },
    }),
    [disabled, saveSelection, insertTextAtCaret, deleteBackwardAtCaret]
  );

  const handleInput = () => {
    const el = editorRef.current;
    if (!el || disabled) return;
    if (!isComposingRef.current) {
      upgradeRawEmojisInDom(el);
    }
    const serialized = serializeEditorDom(el);
    lastSerializedRef.current = serialized;
    saveSelection();
    onChange(serialized);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'Enter' && !e.shiftKey && !isComposingRef.current) {
      e.preventDefault();
      onSubmit?.();
      return;
    }
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      insertTextAtCaret('\n');
      return;
    }
    if (e.key === 'Escape' && onEscape) {
      e.preventDefault();
      onEscape();
      return;
    }
    if (e.key === 'ArrowUp' && !value.trim() && onArrowUpWhenEmpty) {
      e.preventDefault();
      onArrowUpWhenEmpty();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const plain = e.clipboardData.getData('text/plain');
    if (plain) {
      e.preventDefault();
      insertTextAtCaret(plain);
    }
  };

  const isEmpty = !value;

  return (
    <div className={`relative flex-1 min-w-0 ${className}`}>
      {isEmpty && placeholder && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 py-1 text-[15.5px] leading-snug text-[#777777] dark:text-[#8E95A0] truncate"
        >
          {placeholder}
        </div>
      )}
      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder || 'Nachricht eingeben'}
        aria-disabled={disabled}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        onFocus={() => onFocus?.()}
        onBlur={saveSelection}
        onPaste={handlePaste}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={() => {
          isComposingRef.current = false;
          handleInput();
        }}
        className={`w-full min-h-[28px] ${maxHeightClass} overflow-y-auto whitespace-pre-wrap break-words bg-transparent text-[15.5px] text-[#1E1E1E] dark:text-[#F0F2F5] outline-none py-1 leading-snug ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      />
    </div>
  );
});
