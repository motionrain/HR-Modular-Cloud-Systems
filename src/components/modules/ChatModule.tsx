'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Hash,
  Plus,
  Send,
  Paperclip,
  Trash2,
  MessageSquare,
  Users,
  X,
  RefreshCw,
  ArrowLeft,
  Smile,
  Reply,
  Pin,
  PinOff,
  CornerDownRight,
} from 'lucide-react';
import { ChatChannel, ChatMessage, CloudNode, PublicUser } from '@/types';
import { getInitials, isUserOnline } from '@/lib/format';
import { AttachableFile, AttachFileModal } from '@/components/chat/AttachFileModal';
import { ChatUserItem, NewChannelModal } from '@/components/chat/NewChannelModal';
import { EmojiPickerPopover } from '@/components/chat/EmojiPickerPopover';
import { ChatMessageRichContent } from '@/components/chat/ChatMessageRichContent';
import { ChatAttachmentCard, ChatAttachmentInfo } from '@/components/chat/ChatAttachmentCard';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';

export interface ChatModuleProps {
  user: PublicUser;
}

interface EnrichedChannel extends ChatChannel {
  displayName: string;
  peerUsername?: string;
  peerAvatarUrl?: string | null;
  peerStatus?: string;
  peerStatusMessage?: string;
  peerLastSeenAt?: string | null;
  peerIsLoggedIn?: boolean;
  lastMessage?: string;
  lastMessageAt?: string;
  messageCount?: number;
}

const STATUS_DOT: Record<string, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-400',
  dnd: 'bg-rose-500',
  invisible: 'bg-slate-400',
};

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '✅'];

export function ChatModule({ user }: ChatModuleProps) {
  const [channels, setChannels] = useState<EnrichedChannel[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<ChatUserItem[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{
    file: AttachableFile;
    autoShare: boolean;
  } | null>(null);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);

  const [newModalMode, setNewModalMode] = useState<'channel' | 'direct' | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [previewNode, setPreviewNode] = useState<CloudNode | null>(null);

  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const canCreateChannels = user.role === 'admin' || user.permissions.canCreateChannels;
  const activeChannel = channels.find((c) => c._id === activeChannelId) || null;

  const loadChannels = useCallback(async (selectIfEmpty = true) => {
    try {
      const res = await fetch('/api/chat/channels', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const list: EnrichedChannel[] = json.channels || [];
      setChannels(list);
      setDirectoryUsers(json.users || []);
      if (selectIfEmpty && list.length > 0) {
        setActiveChannelId((prev) =>
          prev && list.some((c) => c._id === prev) ? prev : list[0]._id
        );
      }
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  const loadMessages = useCallback(async (channelId: string, silent = false) => {
    if (!silent) setLoadingMessages(true);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channelId)}/messages`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();
      setMessages(json.messages || []);
      setPinnedMessages(json.pinnedMessages || []);
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void loadChannels(true);
  }, [loadChannels]);

  useEffect(() => {
    if (!activeChannelId) return;
    prevMsgCountRef.current = 0;
    setReplyTarget(null);
    setPinsOpen(false);
    setReactPickerMsgId(null);
    void loadMessages(activeChannelId, false);
  }, [activeChannelId, loadMessages]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadChannels(false);
      if (activeChannelId) {
        void loadMessages(activeChannelId, true);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [activeChannelId, loadChannels, loadMessages]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      messagesEndRef.current?.scrollIntoView({
        behavior: prevMsgCountRef.current === 0 ? 'auto' : 'smooth',
      });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const jumpToMessage = (messageId: string) => {
    setPinsOpen(false);
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      setTimeout(() => setHighlightedMsgId((cur) => (cur === messageId ? null : cur)), 2200);
    }
  };

  const handleOpenAttachmentPreview = async (att: ChatAttachmentInfo) => {
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(att.nodeId)}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json.node) {
          setPreviewNode({ ...json.node, sharedRole: json.permission === 'owner' ? undefined : json.permission });
          return;
        }
      }
      // Fallback-Node fuer direkte Vorschau
      setPreviewNode({
        _id: att.nodeId,
        name: att.name,
        type: 'file',
        ownerId: '',
        parentId: null,
        ancestors: [],
        mimeType: att.mimeType || 'application/octet-stream',
        size: att.size || 0,
        version: att.version || 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sharedRole: 'download',
      });
    } catch {
      setError('Vorschau konnte nicht geladen werden.');
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeChannelId) return;
    if (!draft.trim() && !attachedFile) return;

    setError(null);
    setSending(true);
    try {
      const res = await fetch(
        `/api/chat/channels/${encodeURIComponent(activeChannelId)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: draft.trim(),
            attachedNodeId: attachedFile?.file._id || null,
            autoShareFile: attachedFile?.autoShare ?? true,
            replyToMessageId: replyTarget?._id || null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Senden fehlgeschlagen');
        return;
      }
      setDraft('');
      setAttachedFile(null);
      setReplyTarget(null);
      setMessages((prev) => [...prev, json.message]);
      void loadChannels(false);
    } catch {
      setError('Netzwerkfehler beim Senden.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (msgId: string, emoji: string) => {
    setReactPickerMsgId(null);
    // Optimistic Update
    setMessages((prev) =>
      prev.map((m) => {
        if (m._id !== msgId) return m;
        const list = (m.reactions || []).map((r) => ({ ...r, userIds: [...r.userIds] }));
        const hit = list.find((r) => r.emoji === emoji);
        if (hit) {
          if (hit.userIds.includes(user._id)) {
            hit.userIds = hit.userIds.filter((id) => id !== user._id);
          } else {
            hit.userIds.push(user._id);
          }
        } else {
          list.push({ emoji, userIds: [user._id] });
        }
        return { ...m, reactions: list.filter((r) => r.userIds.length > 0) };
      })
    );

    try {
      const res = await fetch(`/api/chat/messages/${encodeURIComponent(msgId)}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji }),
      });
      if (res.ok) {
        const json = await res.json();
        setMessages((prev) =>
          prev.map((m) => (m._id === msgId ? { ...m, reactions: json.reactions || [] } : m))
        );
      }
    } catch {
      if (activeChannelId) void loadMessages(activeChannelId, true);
    }
  };

  const handleTogglePin = async (msgId: string) => {
    try {
      const res = await fetch(`/api/chat/messages/${encodeURIComponent(msgId)}/pin`, {
        method: 'POST',
      });
      if (res.ok && activeChannelId) {
        await loadMessages(activeChannelId, true);
      }
    } catch {
      setError('Anpinnen fehlgeschlagen.');
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    const res = await fetch(`/api/chat/messages/${encodeURIComponent(msgId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m._id !== msgId));
      setPinnedMessages((prev) => prev.filter((m) => m._id !== msgId));
    }
  };

  const handleDeleteChannel = async (ch: EnrichedChannel) => {
    const label = ch.isDirect ? `Direktnachricht mit ${ch.displayName}` : `Kanal #${ch.displayName}`;
    if (!window.confirm(`${label} inklusive aller Nachrichten loeschen?`)) return;

    const res = await fetch(`/api/chat/channels/${encodeURIComponent(ch._id)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Kanal konnte nicht geloescht werden');
      return;
    }
    setActiveChannelId(null);
    setMessages([]);
    setPinnedMessages([]);
    await loadChannels(true);
  };

  const publicChannels = channels.filter((c) => !c.isDirect);
  const directChannels = channels.filter((c) => c.isDirect);

  const canDeleteActiveChannel =
    activeChannel &&
    !(activeChannel.name.toLowerCase() === 'allgemein' && !activeChannel.isDirect) &&
    (user.role === 'admin' ||
      activeChannel.createdBy === user._id ||
      activeChannel.isDirect);

  return (
    <div className="w-full flex-1 min-h-0 rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] shadow-sm overflow-hidden flex">
      {/* LINKE SPALTE: Kanaele & Direktnachrichten */}
      <aside
        className={`w-full md:w-72 lg:w-80 shrink-0 border-r border-[#BDBDBD] dark:border-[#464646] flex flex-col bg-[#E2E2E2] dark:bg-[#2A2A2A] ${
          mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[#BDBDBD] dark:border-[#464646] flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">
            <MessageSquare className="h-5 w-5 text-brand-600" />
            <span>Team-Chat</span>
          </div>
          <div className="flex items-center gap-1">
            {canCreateChannels && (
              <button
                onClick={() => setNewModalMode('channel')}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[#4A4A4A] dark:text-[#CCCCCC]"
                title="Neuen Team-Kanal anlegen"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => setNewModalMode('direct')}
              className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[#4A4A4A] dark:text-[#CCCCCC]"
              title="Direktnachricht starten"
            >
              <Users className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                Team-Kanaele
              </span>
              {canCreateChannels && (
                <button
                  onClick={() => setNewModalMode('channel')}
                  className="text-[11px] text-brand-600 hover:underline font-medium"
                >
                  + Neu
                </button>
              )}
            </div>

            {loadingChannels ? (
              <div className="px-2 py-3 text-xs text-[#666666] dark:text-[#969696]">Lade Kanaele...</div>
            ) : (
              <div className="space-y-1">
                {publicChannels.map((ch) => {
                  const active = ch._id === activeChannelId;
                  return (
                    <button
                      key={ch._id}
                      onClick={() => {
                        setActiveChannelId(ch._id);
                        setMobileShowChat(true);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition ${
                        active
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A] text-[#2E2E2E] dark:text-[#E0E0E0]'
                      }`}
                    >
                      <Hash className={`h-4 w-4 shrink-0 ${active ? 'text-white/90' : 'text-brand-600'}`} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{ch.displayName}</div>
                        {ch.lastMessage && (
                          <div className={`text-[11px] truncate ${active ? 'text-white/75' : 'text-[#666666] dark:text-[#969696]'}`}>
                            {ch.lastMessage}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between px-2 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#666666] dark:text-[#969696]">
                Direktnachrichten
              </span>
              <button
                onClick={() => setNewModalMode('direct')}
                className="text-[11px] text-brand-600 hover:underline font-medium"
              >
                + Chat
              </button>
            </div>

            {directChannels.length === 0 ? (
              <p className="px-2 text-xs text-[#666666] dark:text-[#969696]">
                Noch keine 1:1-Chats gestartet.
              </p>
            ) : (
              <div className="space-y-1">
                {directChannels.map((ch) => {
                  const active = ch._id === activeChannelId;
                  return (
                    <button
                      key={ch._id}
                      onClick={() => {
                        setActiveChannelId(ch._id);
                        setMobileShowChat(true);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition ${
                        active
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'hover:bg-[#D2D2D2] dark:hover:bg-[#3A3A3A] text-[#2E2E2E] dark:text-[#E0E0E0]'
                      }`}
                    >
                      <div className="relative shrink-0">
                        {ch.peerAvatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={ch.peerAvatarUrl} alt={ch.displayName} className="h-8 w-8 rounded-full object-cover" />
                        ) : (
                          <div
                            className={`h-8 w-8 rounded-full text-xs font-bold flex items-center justify-center ${
                              active ? 'bg-white/20 text-white' : 'bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300'
                            }`}
                          >
                            {getInitials(ch.displayName)}
                          </div>
                        )}
                        <span
                          className={`h-2.5 w-2.5 rounded-full absolute -bottom-0.5 -right-0.5 ring-2 ${
                            active ? 'ring-brand-600' : 'ring-slate-50 dark:ring-slate-900'
                          } ${isUserOnline(ch.peerLastSeenAt, ch.peerStatus, ch.peerIsLoggedIn) ? (STATUS_DOT[ch.peerStatus || 'online'] || 'bg-emerald-500') : 'bg-neutral-500'}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{ch.displayName}</div>
                        <div className={`text-[11px] truncate ${active ? 'text-white/75' : 'text-[#666666] dark:text-[#969696]'}`}>
                          {ch.lastMessage || ch.peerStatusMessage || `@${ch.peerUsername}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* RECHTE SPALTE: Aktiver Chatverlauf */}
      <section className={`flex-1 min-w-0 flex flex-col relative ${mobileShowChat ? 'flex' : 'hidden md:flex'}`}>
        {!activeChannel ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[#666666] dark:text-[#969696] p-6">
            Waehle links einen Kanal oder starte eine Direktnachricht.
          </div>
        ) : (
          <>
            {/* Chat-Header mit Angepinnten Nachrichten */}
            <div className="px-4 sm:px-6 py-3 border-b border-[#BDBDBD] dark:border-[#464646] flex items-center justify-between gap-3 relative">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setMobileShowChat(false)}
                  className="md:hidden p-1.5 rounded-lg hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                {activeChannel.isDirect ? (
                  <div className="h-9 w-9 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(activeChannel.displayName)}
                  </div>
                ) : (
                  <div className="h-9 w-9 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 flex items-center justify-center shrink-0">
                    <Hash className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-bold text-[#1E1E1E] dark:text-[#F2F2F2] truncate">
                    {activeChannel.isDirect ? activeChannel.displayName : `#${activeChannel.displayName}`}
                  </h2>
                  <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] truncate">
                    {activeChannel.isDirect
                      ? activeChannel.peerStatusMessage || `@${activeChannel.peerUsername}`
                      : activeChannel.description || 'Oeffentlicher Team-Kanal'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Angepinnte Nachrichten Button (wie Discord) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPinsOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      pinsOpen || pinnedMessages.length > 0
                        ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-transparent text-[#666666] dark:text-[#969696] hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D]'
                    }`}
                    title="Angepinnte Nachrichten anzeigen"
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Angepinnt</span>
                    {pinnedMessages.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                        {pinnedMessages.length}
                      </span>
                    )}
                  </button>

                  {pinsOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setPinsOpen(false)} />
                      <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[65vh] rounded-xl bg-[#EDEDED] dark:bg-[#2B2B2B] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden flex flex-col z-50">
                        <div className="px-4 py-3 bg-[#DFDFDF] dark:bg-[#222222] border-b border-[#BDBDBD] dark:border-[#424242] flex items-center justify-between">
                          <span className="text-xs font-bold flex items-center gap-1.5">
                            <Pin className="h-3.5 w-3.5 text-amber-500" />
                            Angepinnte Nachrichten ({pinnedMessages.length})
                          </span>
                          <button onClick={() => setPinsOpen(false)} className="p-1 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3A3A3A]">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#3E3E3E] p-2 space-y-1">
                          {pinnedMessages.length === 0 ? (
                            <p className="p-4 text-center text-xs text-[#666666] dark:text-[#9A9A9A]">
                              Noch keine Nachrichten in diesem Kanal angepinnt. Fahre ueber eine Nachricht und klicke auf das Pin-Symbol.
                            </p>
                          ) : (
                            pinnedMessages.map((pm) => (
                              <div key={pm._id} className="p-2.5 rounded-lg bg-[#F5F5F5] dark:bg-[#343434] space-y-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold truncate">{pm.senderDisplayName}</span>
                                  <span className="text-[10px] text-[#666666] dark:text-[#9A9A9A] shrink-0">
                                    {new Date(pm.createdAt).toLocaleDateString('de-DE')}
                                  </span>
                                </div>
                                {pm.content && <p className="line-clamp-3 text-[#333333] dark:text-[#DCDCDC]">{pm.content}</p>}
                                {pm.attachedNodeName && (
                                  <div className="text-[11px] font-medium text-[#1473e6] truncate">📎 {pm.attachedNodeName}</div>
                                )}
                                <div className="flex items-center justify-between pt-1">
                                  <button
                                    type="button"
                                    onClick={() => jumpToMessage(pm._id)}
                                    className="text-[11px] font-semibold text-[#1473e6] hover:underline"
                                  >
                                    Zur Nachricht springen
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePin(pm._id)}
                                    className="text-[11px] text-rose-500 hover:underline inline-flex items-center gap-1"
                                  >
                                    <PinOff className="h-3 w-3" /> Entpinnen
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <button
                  onClick={() => void loadMessages(activeChannel._id, false)}
                  className="p-2 rounded-lg text-[#666666] dark:text-[#969696] hover:bg-[#DCDCDC] dark:hover:bg-[#3D3D3D]"
                  title="Nachrichten aktualisieren"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingMessages ? 'animate-spin' : ''}`} />
                </button>
                {canDeleteActiveChannel && (
                  <button
                    onClick={() => void handleDeleteChannel(activeChannel)}
                    className="p-2 rounded-lg text-[#666666] dark:text-[#969696] hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600"
                    title="Kanal loeschen"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="mx-5 mt-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs px-3.5 py-2.5 flex items-center justify-between">
                <span>{error}</span>
                <button onClick={() => setError(null)}><X className="h-3.5 w-3.5" /></button>
              </div>
            )}

            {/* Nachrichtenliste */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {loadingMessages && messages.length === 0 ? (
                <div className="text-center text-xs text-[#666666] dark:text-[#969696] py-10">Lade Verlauf...</div>
              ) : messages.length === 0 ? (
                <div className="text-center py-12">
                  <MessageSquare className="h-10 w-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                  <p className="text-sm font-medium text-[#5A5A5A] dark:text-[#A3A3A3]">
                    Noch keine Nachrichten in diesem Kanal.
                  </p>
                  <p className="text-xs text-[#666666] dark:text-[#969696] mt-0.5">
                    Schreibe die erste Nachricht, teile Bilder/Dokumente mit Vorschau oder reagiere mit Emojis!
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMine = msg.senderId === user._id;
                  const canDelete = isMine || user.role === 'admin';
                  const isHighlighted = highlightedMsgId === msg._id;
                  const msgDate = new Date(msg.createdAt).toLocaleDateString('de-DE', {
                    weekday: 'short',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  });
                  const prevDate =
                    idx > 0
                      ? new Date(messages[idx - 1].createdAt).toLocaleDateString('de-DE', {
                          weekday: 'short',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })
                      : null;

                  return (
                    <React.Fragment key={msg._id}>
                      {msgDate !== prevDate && (
                        <div className="flex items-center gap-3 my-2">
                          <div className="flex-1 h-px bg-[#C4C4C4] dark:bg-[#444444]" />
                          <span className="text-[11px] font-medium text-[#666666] dark:text-[#969696]">{msgDate}</span>
                          <div className="flex-1 h-px bg-[#C4C4C4] dark:bg-[#444444]" />
                        </div>
                      )}

                      <div
                        id={`chat-msg-${msg._id}`}
                        className={`group relative flex items-start gap-3 rounded-xl p-1.5 -mx-1.5 transition ${
                          isMine ? 'flex-row-reverse' : ''
                        } ${isHighlighted ? 'bg-[#1473e6]/20 ring-2 ring-[#1473e6]' : msg.pinned ? 'bg-amber-500/5 border border-amber-500/20' : ''}`}
                      >
                        {msg.senderAvatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={msg.senderAvatarUrl}
                            alt={msg.senderDisplayName}
                            className="h-8 w-8 rounded-full object-cover shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {getInitials(msg.senderDisplayName || msg.senderUsername)}
                          </div>
                        )}

                        <div className={`max-w-[82%] sm:max-w-[74%] space-y-1 ${isMine ? 'items-end flex flex-col' : ''}`}>
                          {/* Absender + Zeit + Pin-Badge + Discord Hover-Aktionsleiste */}
                          <div className={`flex items-center gap-2 text-[11px] text-[#666666] dark:text-[#969696] px-1 flex-wrap ${isMine ? 'justify-end' : ''}`}>
                            <span className="font-semibold text-[#4A4A4A] dark:text-[#CCCCCC]">
                              {msg.senderDisplayName}
                            </span>
                            <span>
                              {new Date(msg.createdAt).toLocaleTimeString('de-DE', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {msg.pinned && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                <Pin className="h-2.5 w-2.5" /> Angepinnt
                              </span>
                            )}

                            {/* Interaktive Discord-Aktionsleiste */}
                            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition inline-flex items-center gap-0.5 rounded-lg bg-[#E0E0E0] dark:bg-[#242424] border border-[#B8B8B8] dark:border-[#464646] px-1 py-0.5 shadow-sm relative">
                              {QUICK_REACTIONS.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => void handleToggleReaction(msg._id, em)}
                                  className="h-5 w-5 rounded hover:bg-[#CFCFCF] dark:hover:bg-[#3A3A3A] flex items-center justify-center text-xs"
                                  title={`Mit ${em} reagieren`}
                                >
                                  {em}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setReactPickerMsgId(reactPickerMsgId === msg._id ? null : msg._id)}
                                className="p-1 rounded hover:bg-[#CFCFCF] dark:hover:bg-[#3A3A3A] text-[#4A4A4A] dark:text-[#CCCCCC]"
                                title="Weitere Emoji-Reaktion"
                              >
                                <Smile className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTarget(msg);
                                  inputRef.current?.focus();
                                }}
                                className="p-1 rounded hover:bg-[#CFCFCF] dark:hover:bg-[#3A3A3A] text-[#4A4A4A] dark:text-[#CCCCCC]"
                                title="Auf diese Nachricht antworten"
                              >
                                <Reply className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleTogglePin(msg._id)}
                                className={`p-1 rounded hover:bg-[#CFCFCF] dark:hover:bg-[#3A3A3A] ${
                                  msg.pinned ? 'text-amber-500' : 'text-[#4A4A4A] dark:text-[#CCCCCC]'
                                }`}
                                title={msg.pinned ? 'Nachricht entpinnen' : 'Nachricht anpinnen'}
                              >
                                {msg.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg._id)}
                                  className="p-1 rounded hover:bg-rose-500/20 text-rose-500"
                                  title="Nachricht loeschen"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Zitat-Block wenn diese Nachricht eine Antwort ist */}
                          {msg.replyTo && (
                            <button
                              type="button"
                              onClick={() => jumpToMessage(msg.replyTo!.messageId)}
                              className="flex items-center gap-1.5 rounded-lg bg-[#DFDFDF]/80 dark:bg-[#262626] border-l-2 border-[#1473e6] px-2.5 py-1 text-[11px] text-[#4A4A4A] dark:text-[#BDBDBD] hover:bg-[#D2D2D2] dark:hover:bg-[#2F2F2F] max-w-full text-left"
                            >
                              <CornerDownRight className="h-3 w-3 text-[#1473e6] shrink-0" />
                              <span className="font-bold shrink-0">{msg.replyTo.senderDisplayName}:</span>
                              <span className="truncate">
                                {msg.replyTo.contentPreview || (msg.replyTo.attachedNodeName ? `📎 ${msg.replyTo.attachedNodeName}` : 'Nachricht')}
                              </span>
                            </button>
                          )}

                          {/* Nachrichten-Blase */}
                          <div
                            className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                              isMine
                                ? 'bg-brand-600 text-white rounded-tr-sm'
                                : 'bg-[#DFDFDF] dark:bg-[#383838] text-[#242424] dark:text-[#ECECEC] rounded-tl-sm'
                            }`}
                          >
                            {msg.content && (
                              <ChatMessageRichContent content={msg.content} isMine={isMine} />
                            )}

                            {msg.attachedNodeId && msg.attachedNodeName && (
                              <ChatAttachmentCard
                                attachment={{
                                  nodeId: msg.attachedNodeId,
                                  name: msg.attachedNodeName,
                                  mimeType: msg.attachedNodeMimeType,
                                  size: msg.attachedNodeSize,
                                  version: msg.attachedNodeVersion,
                                }}
                                isMine={isMine}
                                onOpenPreview={(att) => void handleOpenAttachmentPreview(att)}
                              />
                            )}
                          </div>

                          {/* Emoji-Reaktionen unter der Nachricht (wie Discord) */}
                          {(msg.reactions && msg.reactions.length > 0) && (
                            <div className={`flex flex-wrap items-center gap-1 pt-0.5 ${isMine ? 'justify-end' : ''}`}>
                              {msg.reactions.map((r) => {
                                const mine = r.userIds.includes(user._id);
                                return (
                                  <button
                                    key={r.emoji}
                                    type="button"
                                    onClick={() => void handleToggleReaction(msg._id, r.emoji)}
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold border transition ${
                                      mine
                                        ? 'bg-[#1473e6]/20 border-[#1473e6] text-[#1473e6] dark:text-[#84B8F8]'
                                        : 'bg-[#E2E2E2] dark:bg-[#282828] border-[#BEBEBE] dark:border-[#4A4A4A] hover:border-[#1473e6]'
                                    }`}
                                    title="Reaktion hinzufuegen / entfernen"
                                  >
                                    <span>{r.emoji}</span>
                                    <span className="text-[11px]">{r.userIds.length}</span>
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => setReactPickerMsgId(reactPickerMsgId === msg._id ? null : msg._id)}
                                className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-[#E2E2E2] dark:bg-[#282828] border border-[#BEBEBE] dark:border-[#4A4A4A] hover:border-[#1473e6] text-[#555555] dark:text-[#CCCCCC]"
                                title="Reaktion hinzufuegen"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {/* Emoji-Picker Popover fuer diese Nachricht */}
                          {reactPickerMsgId === msg._id && (
                            <div className="relative z-50">
                              <EmojiPickerPopover
                                onSelect={(emoji) => void handleToggleReaction(msg._id, emoji)}
                                onClose={() => setReactPickerMsgId(null)}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Eingabe-Leiste */}
            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-[#BDBDBD] dark:border-[#464646] bg-[#DFDFDF] dark:bg-[#282828] space-y-2"
            >
              {/* Antwort-Vorschau ueber der Eingabe */}
              {replyTarget && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#E8EEF5] dark:bg-[#1E334D] border border-[#96B8E0] dark:border-[#345B8A] px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Reply className="h-3.5 w-3.5 text-[#1473e6] shrink-0" />
                    <span className="font-bold shrink-0">Antwort an {replyTarget.senderDisplayName}:</span>
                    <span className="truncate opacity-80">
                      {replyTarget.content || (replyTarget.attachedNodeName ? `📎 ${replyTarget.attachedNodeName}` : '')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="p-1 rounded hover:bg-black/10 shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Angehaengte Datei Vorschau */}
              {attachedFile && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-brand-50 dark:bg-brand-900/30 border border-brand-200 dark:border-brand-800 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 text-brand-700 dark:text-brand-300 font-medium">
                    <Paperclip className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{attachedFile.file.name}</span>
                    {attachedFile.autoShare && !attachedFile.file.isGlobal && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-600/15">
                        Auto-Freigabe
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    className="p-1 rounded hover:bg-brand-200/50 text-brand-700 dark:text-brand-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2 relative">
                {emojiOpen && (
                  <EmojiPickerPopover
                    onSelect={(emoji) => setDraft((prev) => prev + emoji)}
                    onClose={() => setEmojiOpen(false)}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setEmojiOpen((v) => !v)}
                  className="p-2.5 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] hover:bg-slate-100 dark:hover:bg-slate-700 text-[#4A4A4A] dark:text-[#CCCCCC] transition shrink-0"
                  title="Emoji einfuegen"
                >
                  <Smile className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAttachOpen(true)}
                  className="p-2.5 rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] hover:bg-slate-100 dark:hover:bg-slate-700 text-[#4A4A4A] dark:text-[#CCCCCC] transition shrink-0"
                  title="Cloud-Datei anhaengen oder vom PC hochladen"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <textarea
                  ref={inputRef}
                  rows={1}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`Nachricht an ${activeChannel.isDirect ? activeChannel.displayName : `#${activeChannel.displayName}`} schreiben...`}
                  className="flex-1 resize-none rounded-xl border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3.5 py-2.5 text-sm outline-none focus:border-brand-600 max-h-32"
                />

                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !attachedFile)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold px-4 py-2.5 text-sm shadow-sm transition shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Senden</span>
                </button>
              </div>
            </form>
          </>
        )}
      </section>

      {/* Modals */}
      {newModalMode && (
        <NewChannelModal
          initialMode={newModalMode}
          canCreateChannels={canCreateChannels}
          users={directoryUsers}
          onCreated={async (channelId) => {
            await loadChannels(false);
            setActiveChannelId(channelId);
            setMobileShowChat(true);
          }}
          onClose={() => setNewModalMode(null)}
        />
      )}

      {attachOpen && (
        <AttachFileModal
          onSelect={(file, autoShare) => {
            setAttachedFile({ file, autoShare });
            setAttachOpen(false);
          }}
          onClose={() => setAttachOpen(false)}
        />
      )}

      {previewNode && (
        <FilePreviewModal
          node={previewNode}
          canDownload={true}
          canEdit={
            previewNode.ownerId === user._id ||
            user.role === 'admin' ||
            previewNode.sharedRole === 'edit'
          }
          onClose={() => setPreviewNode(null)}
        />
      )}
    </div>
  );
}
