'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Smile,
  Reply,
  Pin,
  PinOff,
  Search,
  Menu,
  Copy,
  Image as ImageIcon,
  FolderOpen,
  MoreHorizontal,
  Info,
  ChevronDown,
  ChevronRight,
  Lock,
  Pencil,
  FolderPlus,
  Check,
  Settings2,
  VolumeX,
  AlertTriangle,
  Keyboard,
} from 'lucide-react';
import { ChatCategory, ChatChannel, ChatMessage, ChatWarningRecord, CloudNode, PublicUser, RoleManagerSettings, UserAvatarEffectConfig, UserRole } from '@/types';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';
import { playNotificationSound } from '@/lib/sound';
import { isUserOnline } from '@/lib/format';
import { getStyledNameProps, UserAvatar } from '@/components/UserAvatar';
import { DEFAULT_SYSTEM_ROLE_STYLES, getRoleBadgeStyle, resolveEffectivePermissions } from '@/lib/roles';
import { AttachableFile, AttachFileModal } from '@/components/chat/AttachFileModal';
import { ChatUserItem, NewChannelModal } from '@/components/chat/NewChannelModal';
import { GroupMemberDetail, GroupSettingsModal } from '@/components/chat/GroupSettingsModal';
import { ChatProfileSeed, ChatUserProfileModal } from '@/components/chat/ChatUserProfileModal';
import { EmojiPickerPopover } from '@/components/chat/EmojiPickerPopover';
import { GifPickerPopover } from '@/components/chat/GifPickerPopover';
import { ChatMessageRichContent } from '@/components/chat/ChatMessageRichContent';
import { DiscordEmoji } from '@/components/chat/DiscordEmoji';
import { ChatCategoryManagerModal } from '@/components/chat/ChatCategoryManagerModal';
import { ChannelSettingsModal } from '@/components/chat/ChannelSettingsModal';
import { DiscordChatComposerHandle, DiscordChatComposerInput } from '@/components/chat/DiscordChatComposerInput';
import { formatMuteUntilDe, getEffectiveChatMuteStatus, getUnacknowledgedWarnings } from '@/lib/chat-moderation';
import { ChatAttachmentCard, ChatAttachmentInfo } from '@/components/chat/ChatAttachmentCard';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';

export interface ChatModuleProps {
  user: PublicUser;
  roleSettings?: RoleManagerSettings | null;
  initialChannelId?: string | null;
  onClearInitialChannelId?: () => void;
}

interface EnrichedChannel extends ChatChannel {
  displayName: string;
  peerUsername?: string;
  peerAvatarUrl?: string | null;
  peerAvatarEffect?: UserAvatarEffectConfig | null;
  peerStatus?: string;
  peerStatusMessage?: string;
  peerLastSeenAt?: string | null;
  peerIsLoggedIn?: boolean;
  lastMessage?: string;
  lastMessageAt?: string;
  messageCount?: number;
  unreadCount?: number;
  memberCount?: number;
  memberDetails?: GroupMemberDetail[];
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '🐴', '✅'];

function formatDiscordTimestamp(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const timeStr = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return timeStr;
  return `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${timeStr}`;
}

function getSystemChatBadge(
  role?: UserRole,
  roleLabel?: string,
  roleColor?: string | null,
  isChild?: boolean
): { label: string; colorHex: string } | null {
  if (role === 'admin' || role === 'vorstand' || role === 'vorstand2' || role === 'manager' || role === 'verwaltung') {
    const def = DEFAULT_SYSTEM_ROLE_STYLES[role];
    return {
      label: (roleLabel || def.label).toUpperCase(),
      colorHex: roleColor || def.colorHex,
    };
  }
  if (isChild) {
    return { label: 'KIND', colorHex: '#D97706' };
  }
  return null;
}

export function ChatModule({ user, roleSettings = null, initialChannelId, onClearInitialChannelId }: ChatModuleProps) {
  const [channels, setChannels] = useState<EnrichedChannel[]>([]);
  const [categories, setCategories] = useState<ChatCategory[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<ChatUserItem[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Eingabe & Medien
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingQuickPhoto, setUploadingQuickPhoto] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{
    file: AttachableFile;
    autoShare: boolean;
  } | null>(null);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);

  // Discord Panels, Drawer & Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [pickerMode, setPickerMode] = useState<'none' | 'emoji' | 'gif'>('none');
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  // Wenn das Emoji-/GIF-Panel auf dem Handy unter dem Eingabefeld aufklappt,
  // die letzte Nachricht direkt ueber der Eingabeleiste sichtbar halten.
  useEffect(() => {
    if (!isMobileViewport || pickerMode === 'none') return;
    const t = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }, 60);
    return () => window.clearTimeout(t);
  }, [isMobileViewport, pickerMode]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [newModalMode, setNewModalMode] = useState<'channel' | 'group' | 'direct' | null>(null);
  const [newModalCategoryId, setNewModalCategoryId] = useState<string | null>(null);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [collapsedCatIds, setCollapsedCatIds] = useState<string[]>([]);
  const [membersExpanded, setMembersExpanded] = useState<boolean>(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [preselectedGroupMemberIds, setPreselectedGroupMemberIds] = useState<string[]>([]);
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [channelSettingsOpen, setChannelSettingsOpen] = useState(false);
  const [myModeration, setMyModeration] = useState<{
    isMuted: boolean;
    mutedUntil: string | null;
    muteReason: string | null;
    mutedByName: string | null;
    warnings: ChatWarningRecord[];
  }>(() => {
    const initialMute = getEffectiveChatMuteStatus(user);
    return {
      isMuted: initialMute.isMuted,
      mutedUntil: initialMute.mutedUntil,
      muteReason: initialMute.reason,
      mutedByName: initialMute.mutedByName,
      warnings: Array.isArray(user.chatWarnings) ? user.chatWarnings : [],
    };
  });
  const [ackBusy, setAckBusy] = useState(false);
  const [profileCard, setProfileCard] = useState<{ userId: string; seed?: ChatProfileSeed } | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [mobileActionMsg, setMobileActionMsg] = useState<ChatMessage | null>(null);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [previewNode, setPreviewNode] = useState<CloudNode | null>(null);
  const [startingDmUserId, setStartingDmUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const inputRef = useRef<DiscordChatComposerHandle | null>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const activeChannelIdRef = useRef<string | null>(null);
  const loadAbortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef<boolean>(false);
  activeChannelIdRef.current = activeChannelId;

  const [chatCaps, setChatCaps] = useState<{
    canCreatePrivateGroups: boolean;
    canManageGlobalChannels: boolean;
    canDeleteGlobalChannels: boolean;
    canClearChannels: boolean;
    canModerateChat: boolean;
  } | null>(null);

  const effChat = resolveEffectivePermissions(user, roleSettings);
  const canCreatePrivateGroups = chatCaps?.canCreatePrivateGroups ?? effChat.capabilities.canCreatePrivateGroups;
  const canCreateChannels = chatCaps?.canManageGlobalChannels ?? effChat.capabilities.canManageGlobalChannels;
  const canDeleteGlobalChannels = chatCaps?.canDeleteGlobalChannels ?? effChat.capabilities.canDeleteGlobalChannels;
  const canClearChannels = chatCaps?.canClearChannels ?? effChat.capabilities.canClearChannels;
  const canModerateChat = chatCaps?.canModerateChat ?? effChat.capabilities.canModerateChat;
  const activeChannel = channels.find((c) => c._id === activeChannelId) || null;

  const loadChannels = useCallback(async (selectIfEmpty = true) => {
    try {
      const res = await fetch('/api/chat/channels', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const list: EnrichedChannel[] = json.channels || [];
      setChannels(list);
      setCategories(Array.isArray(json.categories) ? json.categories : []);
      setDirectoryUsers(json.users || []);
      if (json.myModeration) {
        setMyModeration(json.myModeration);
      }
      if (json.chatCapabilities) {
        setChatCaps(json.chatCapabilities);
      }
      if (selectIfEmpty && list.length > 0) {
        setActiveChannelId((prev) => {
          if (prev && list.some((c) => c._id === prev)) return prev;
          if (typeof window !== 'undefined') {
            const urlCh = new URLSearchParams(window.location.search).get('channelId');
            if (urlCh && list.some((c) => c._id === urlCh)) return urlCh;
            try {
              const savedCh = window.sessionStorage.getItem('hr_cloud_chat_channel_v1');
              if (savedCh && list.some((c) => c._id === savedCh)) return savedCh;
            } catch {
              // ignorieren
            }
          }
          return list[0]._id;
        });
      }
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  const loadMessages = useCallback(async (channelId: string, silent = false) => {
    if (!silent) {
      setLoadingMessages(true);
      if (loadAbortRef.current) loadAbortRef.current.abort();
      loadAbortRef.current = new AbortController();
    }
    const signal = !silent ? loadAbortRef.current?.signal : undefined;
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channelId)}/messages`, {
        cache: 'no-store',
        signal,
      });
      if (!res.ok) return;
      const json = await res.json();
      // Veraltete Antwort verwerfen, falls inzwischen ein anderer Kanal gewaehlt wurde!
      if (activeChannelIdRef.current !== channelId) return;
      const rawList: ChatMessage[] = Array.isArray(json.messages) ? json.messages : [];
      const seen = new Set<string>();
      const cleanList = rawList.filter((m) => {
        if (!m || m.channelId !== channelId || seen.has(m._id)) return false;
        seen.add(m._id);
        return true;
      });
      setMessages(cleanList);
      setPinnedMessages(Array.isArray(json.pinnedMessages) ? json.pinnedMessages : []);
      setChannels((prev) =>
        prev.map((c) => (c._id === channelId ? { ...c, unreadCount: 0 } : c))
      );
      window.dispatchEvent(new Event('hr-notifications-changed'));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
    } finally {
      if (!silent && activeChannelIdRef.current === channelId) {
        setLoadingMessages(false);
      }
    }
  }, []);

  useEffect(() => {
    try {
      const savedCats = window.localStorage.getItem('hr_chat_collapsed_cats_v1');
      if (savedCats) {
        const parsed = JSON.parse(savedCats);
        if (Array.isArray(parsed)) setCollapsedCatIds(parsed.filter((x) => typeof x === 'string'));
      }
      const savedMem = window.localStorage.getItem('hr_chat_members_expanded_v1');
      if (savedMem === '1') setMembersExpanded(true);
    } catch {
      // ignorieren
    }
    void loadChannels(true);
  }, [loadChannels]);

  const toggleCategoryCollapse = (catId: string) => {
    setCollapsedCatIds((prev) => {
      const next = prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId];
      try {
        window.localStorage.setItem('hr_chat_collapsed_cats_v1', JSON.stringify(next));
      } catch {
        // ignorieren
      }
      return next;
    });
  };

  const toggleMembersExpanded = () => {
    setMembersExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('hr_chat_members_expanded_v1', next ? '1' : '0');
      } catch {
        // ignorieren
      }
      return next;
    });
  };

  useEffect(() => {
    if (initialChannelId) {
      setActiveChannelId(initialChannelId);
      setDrawerOpen(false);
      onClearInitialChannelId?.();
    }
  }, [initialChannelId, onClearInitialChannelId]);

  useEffect(() => {
    if (!activeChannelId || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem('hr_cloud_chat_channel_v1', activeChannelId);
      const url = new URL(window.location.href);
      if (url.searchParams.get('module') === 'chat') {
        url.searchParams.set('channelId', activeChannelId);
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
      }
    } catch {
      // ignorieren
    }
  }, [activeChannelId]);

  useEffect(() => {
    if (!activeChannelId) return;
    prevMsgCountRef.current = 0;
    setMessages([]);
    setPinnedMessages([]);
    setPinsOpen(false);
    setReplyTarget(null);
    setEditingMsgId(null);
    setEditDraft('');
    setPickerMode('none');
    setChatSearchOpen(false);
    setChatSearchQuery('');
    void loadMessages(activeChannelId, false);

    // Echtzeit-Empfang via SSE: neue Nachrichten sofort ohne Extra-Request einhaengen!
    const unsubRealtime = subscribeRealtimeTopics(
      ['chat'],
      (ev) => {
        if (
          ev.action === 'message_created' &&
          ev.channelId === activeChannelId &&
          ev.message &&
          ev.message.channelId === activeChannelId
        ) {
          const incoming = ev.message;
          setMessages((prev) => {
            if (prev.some((m) => m._id === incoming._id)) return prev;
            return [...prev, incoming];
          });
          const preview =
            incoming.content?.trim() ||
            (incoming.gifUrl
              ? '🎞️ GIF'
              : incoming.attachedNodeName
              ? `📎 ${incoming.attachedNodeName}`
              : '');
          setChannels((prev) =>
            prev.map((c) =>
              c._id === activeChannelId
                ? {
                    ...c,
                    lastMessage: preview || c.lastMessage,
                    lastMessageAt: incoming.createdAt,
                    unreadCount: 0,
                  }
                : c
            )
          );
          if (incoming.senderId !== user._id) {
            playNotificationSound('chat');
          }
          if (incoming.senderId !== user._id && document.visibilityState === 'visible') {
            void fetch('/api/notifications', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'mark_chat_channel', channelId: activeChannelId }),
            }).then(() => window.dispatchEvent(new Event('hr-notifications-changed')));
          }
          return;
        }
        if (
          ev.action === 'message_edited' &&
          ev.channelId === activeChannelId &&
          ev.message
        ) {
          const edited = ev.message;
          setMessages((prev) =>
            prev.map((m) =>
              m._id === edited._id
                ? { ...m, content: edited.content, editedAt: edited.editedAt }
                : m
            )
          );
          setPinnedMessages((prev) =>
            prev.map((m) =>
              m._id === edited._id
                ? { ...m, content: edited.content, editedAt: edited.editedAt }
                : m
            )
          );
          return;
        }
        if (ev.action === 'channel_cleared' && ev.channelId === activeChannelId) {
          void loadMessages(activeChannelId, true);
          void loadChannels(false);
          return;
        }
        if (ev.action === 'moderation_updated') {
          void loadChannels(false);
          return;
        }
        if (ev.channelId === activeChannelId || ev.topic === 'all' || !ev.channelId) {
          void loadMessages(activeChannelId, true);
        }
        void loadChannels(false);
      },
      0
    );

    // Leichter Sicherheits-Fallback (25s statt 3,5s Dauerpolling)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadMessages(activeChannelId, true);
        void loadChannels(false);
      }
    }, 25_000);

    return () => {
      unsubRealtime();
      clearInterval(timer);
    };
  }, [activeChannelId, loadChannels, loadMessages, user._id]);

  useEffect(() => {
    if (!chatSearchQuery && messages.length > prevMsgCountRef.current) {
      messagesEndRef.current?.scrollIntoView({
        behavior: prevMsgCountRef.current === 0 ? 'auto' : 'smooth',
      });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, chatSearchQuery]);

  const jumpToMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      setTimeout(() => setHighlightedMsgId((cur) => (cur === messageId ? null : cur)), 2200);
    }
  };

  const openUserProfile = (userId: string, seed?: ChatProfileSeed) => {
    setDrawerOpen(false);
    setProfileCard({ userId, seed });
  };

  const startPrivateChatById = async (targetUserId: string) => {
    const existing = channels.find(
      (c) => c.isDirect && c.members.includes(targetUserId) && c.members.includes(user._id)
    );
    if (existing) {
      setActiveChannelId(existing._id);
      setDrawerOpen(false);
      return;
    }

    setStartingDmUserId(targetUserId);
    setError(null);
    try {
      const res = await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'direct', targetUserId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Direktnachricht konnte nicht gestartet werden.');
        return;
      }
      await loadChannels(false);
      if (json.channel?._id) {
        setActiveChannelId(json.channel._id);
      }
      setDrawerOpen(false);
    } finally {
      setStartingDmUserId(null);
    }
  };

  // Direktnachricht mit einem Benutzer aus der linken Leiste per 1 Klick oeffnen/erstellen
  const handleQuickStartDm = async (targetUser: ChatUserItem) => {
    const existing = channels.find(
      (c) => c.isDirect && c.members.includes(targetUser._id) && c.members.includes(user._id)
    );
    if (existing) {
      setActiveChannelId(existing._id);
      setDrawerOpen(false);
      return;
    }

    setStartingDmUserId(targetUser._id);
    setError(null);
    try {
      const res = await fetch('/api/chat/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'direct', targetUserId: targetUser._id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Direktnachricht konnte nicht gestartet werden.');
        return;
      }
      await loadChannels(false);
      if (json.channel?._id) {
        setActiveChannelId(json.channel._id);
      }
      setDrawerOpen(false);
    } finally {
      setStartingDmUserId(null);
    }
  };

  const sendChatPayload = async (payload: {
    content?: string;
    gifUrl?: string | null;
    gifTitle?: string | null;
    attachedNodeId?: string | null;
    autoShareFile?: boolean;
    replyToMessageId?: string | null;
  }) => {
    const targetChannelId = activeChannelIdRef.current;
    if (!targetChannelId || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(targetChannelId)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Senden fehlgeschlagen');
        return;
      }
      const createdMsg: ChatMessage | undefined = json.message;
      if (createdMsg && activeChannelIdRef.current === targetChannelId && createdMsg.channelId === targetChannelId) {
        setMessages((prev) =>
          prev.some((m) => m._id === createdMsg._id) ? prev : [...prev, createdMsg]
        );
      }
      setDraft('');
      setAttachedFile(null);
      setReplyTarget(null);
      setPickerMode('none');
      void loadChannels(false);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeChannelId || (!draft.trim() && !attachedFile)) return;
    await sendChatPayload({
      content: draft.trim(),
      attachedNodeId: attachedFile?.file._id || null,
      autoShareFile: attachedFile?.autoShare ?? true,
      replyToMessageId: replyTarget?._id || null,
    });
  };

  const handleSendGif = async (gifUrl: string, gifTitle: string) => {
    if (!activeChannelId) return;
    await sendChatPayload({
      content: draft.trim(),
      gifUrl,
      gifTitle,
      replyToMessageId: replyTarget?._id || null,
    });
  };

  // Direktes Foto / Datei vom Handy ueber das "+"-Menue hochladen & sofort anhaengen
  const handleQuickPhotoUpload = async (file: File) => {
    setUploadingQuickPhoto(true);
    setAttachMenuOpen(false);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('files', file);
      const res = await fetch('/api/files/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok || !json.nodes?.[0]) {
        setError(json.error || 'Datei-Upload fehlgeschlagen.');
        return;
      }
      const n = json.nodes[0];
      setAttachedFile({
        file: {
          _id: n._id,
          name: n.name,
          size: n.size,
          mimeType: n.mimeType,
          updatedAt: n.updatedAt,
          isOwn: true,
        },
        autoShare: true,
      });
      inputRef.current?.focus();
    } catch {
      setError('Netzwerkfehler beim Hochladen.');
    } finally {
      setUploadingQuickPhoto(false);
      if (quickPhotoInputRef.current) quickPhotoInputRef.current.value = '';
    }
  };

  const handleToggleReaction = async (msgId: string, emoji: string) => {
    setReactPickerMsgId(null);
    setMobileActionMsg(null);
    setMessages((prev) =>
      prev.map((m) => {
        if (m._id !== msgId) return m;
        const cur = [...(m.reactions || [])];
        const idx = cur.findIndex((r) => r.emoji === emoji);
        if (idx === -1) {
          cur.push({ emoji, userIds: [user._id] });
        } else {
          const exists = cur[idx].userIds.includes(user._id);
          const nextUsers = exists
            ? cur[idx].userIds.filter((id) => id !== user._id)
            : [...cur[idx].userIds, user._id];
          if (nextUsers.length === 0) cur.splice(idx, 1);
          else cur[idx] = { emoji, userIds: nextUsers };
        }
        return { ...m, reactions: cur };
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
    setMobileActionMsg(null);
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

  const handleAcknowledgeWarnings = async () => {
    setAckBusy(true);
    try {
      const res = await fetch('/api/chat/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'acknowledge_warnings' }),
      });
      if (res.ok) {
        const json = await res.json();
        setMyModeration((prev) => ({
          ...prev,
          warnings: Array.isArray(json.chatWarnings) ? json.chatWarnings : prev.warnings,
        }));
      }
    } finally {
      setAckBusy(false);
    }
  };

  const startEditMessage = (msg: ChatMessage) => {
    setMobileActionMsg(null);
    setEditingMsgId(msg._id);
    setEditDraft(msg.content || '');
  };

  const cancelEditMessage = () => {
    setEditingMsgId(null);
    setEditDraft('');
  };

  const handleSaveEdit = async (msgId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setError('Nachricht darf nicht leer sein — nutze stattdessen Löschen.');
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(`/api/chat/messages/${encodeURIComponent(msgId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Nachricht konnte nicht bearbeitet werden.');
        return;
      }
      const editedAt = json.message?.editedAt || new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) => (m._id === msgId ? { ...m, content: trimmed, editedAt } : m))
      );
      setPinnedMessages((prev) =>
        prev.map((m) => (m._id === msgId ? { ...m, content: trimmed, editedAt } : m))
      );
      setEditingMsgId(null);
      setEditDraft('');
      void loadChannels(false);
    } catch {
      setError('Netzwerkfehler beim Speichern der Bearbeitung.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    setMobileActionMsg(null);
    const res = await fetch(`/api/chat/messages/${encodeURIComponent(msgId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (editingMsgId === msgId) cancelEditMessage();
      setMessages((prev) => prev.filter((m) => m._id !== msgId));
      setPinnedMessages((prev) => prev.filter((m) => m._id !== msgId));
    }
  };

  const handleDeleteChannel = async (ch: EnrichedChannel) => {
    const isGroupCh = Boolean(ch.isGroup) || (!ch.isDirect && !ch.isPublic);
    const label = ch.isDirect
      ? `Direktnachricht mit ${ch.displayName}`
      : isGroupCh
      ? `Gruppe „${ch.displayName}“`
      : `Kanal #${ch.displayName}`;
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

  // @Erwaehnung Autovervollstaendigung
  const mentionQuery = useMemo(() => {
    const match = draft.match(/(?:^|\s)@([a-zA-Z0-9äöüÄÖÜß._-]{0,24})$/);
    return match ? match[1].toLowerCase() : null;
  }, [draft]);

  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const isPrivateGroup =
      activeChannel && (Boolean(activeChannel.isGroup) || (!activeChannel.isDirect && !activeChannel.isPublic));
    const pool = isPrivateGroup
      ? directoryUsers.filter((u) => (activeChannel?.members || []).includes(u._id))
      : directoryUsers;
    const list: Array<{ handle: string; label: string }> = [
      { handle: 'alle', label: isPrivateGroup ? 'Alle in der Gruppe' : 'Alle im Kanal' },
      ...pool.map((u) => ({
        handle: u.displayName.replace(/\s+/g, '') || u.username,
        label: `${u.displayName} (@${u.username})`,
      })),
    ];
    return list
      .filter(
        (item) =>
          !mentionQuery ||
          item.handle.toLowerCase().includes(mentionQuery) ||
          item.label.toLowerCase().includes(mentionQuery)
      )
      .slice(0, 6);
  }, [activeChannel, directoryUsers, mentionQuery]);

  const applyMention = (handle: string) => {
    setDraft((prev) => prev.replace(/(^|\s)@[a-zA-Z0-9äöüÄÖÜß._-]{0,24}$/, `$1@${handle} `));
    inputRef.current?.focus();
  };

  // Gefilterte Kanäle, Gruppen-Chats & Benutzer fuer die linke Discord-Leiste
  const sq = sidebarSearch.trim().toLowerCase();
  const publicChannels = channels.filter(
    (c) => !c.isDirect && !c.isGroup && c.isPublic && (!sq || c.displayName.toLowerCase().includes(sq))
  );
  const groupChannels = channels.filter(
    (c) =>
      !c.isDirect &&
      (Boolean(c.isGroup) || !c.isPublic) &&
      (!sq ||
        c.displayName.toLowerCase().includes(sq) ||
        (c.memberDetails || []).some((m) => m.displayName.toLowerCase().includes(sq)))
  );
  const directChannels = channels.filter(
    (c) =>
      c.isDirect &&
      (!sq ||
        c.displayName.toLowerCase().includes(sq) ||
        (c.peerUsername || '').toLowerCase().includes(sq))
  );
  const filteredMembers = useMemo(() => {
    const sorted = [...directoryUsers].sort((a, b) => {
      const oa = isUserOnline(a.lastSeenAt, a.status, a.isLoggedIn) ? 0 : 1;
      const ob = isUserOnline(b.lastSeenAt, b.status, b.isLoggedIn) ? 0 : 1;
      if (oa !== ob) return oa - ob;
      return a.displayName.localeCompare(b.displayName, 'de');
    });
    if (!sq) return sorted;
    return sorted.filter(
      (u) =>
        u.displayName.toLowerCase().includes(sq) || u.username.toLowerCase().includes(sq)
    );
  }, [directoryUsers, sq]);

  const onlineMembersCount = directoryUsers.filter((u) =>
    isUserOnline(u.lastSeenAt, u.status, u.isLoggedIn)
  ).length;

  const displayedMembers = useMemo(() => {
    if (membersExpanded || sq) return filteredMembers;
    return filteredMembers.filter((m) => isUserOnline(m.lastSeenAt, m.status, m.isLoggedIn));
  }, [filteredMembers, membersExpanded, sq]);

  const validCategoryIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories]);
  const uncategorizedPublicChannels = useMemo(
    () => publicChannels.filter((ch) => !ch.categoryId || !validCategoryIds.has(ch.categoryId)),
    [publicChannels, validCategoryIds]
  );

  // In-Chat Suche + strikte Kanal-Isolierung & Duplikat-Schutz
  const visibleMessages = useMemo(() => {
    const seen = new Set<string>();
    const scoped = messages.filter((m) => {
      if (!m || !m._id) return false;
      if (activeChannelId && m.channelId !== activeChannelId) return false;
      if (seen.has(m._id)) return false;
      seen.add(m._id);
      return true;
    });
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter(
      (m) =>
        (m.content || '').toLowerCase().includes(q) ||
        (m.senderDisplayName || '').toLowerCase().includes(q) ||
        (m.attachedNodeName || '').toLowerCase().includes(q) ||
        (m.gifTitle || '').toLowerCase().includes(q)
    );
  }, [activeChannelId, chatSearchQuery, messages]);

  const isActiveGroup = Boolean(
    activeChannel && (activeChannel.isGroup || (!activeChannel.isDirect && !activeChannel.isPublic))
  );
  const canDeleteActiveChannel =
    activeChannel &&
    !(activeChannel.name.toLowerCase() === 'allgemein' && !activeChannel.isDirect && !isActiveGroup) &&
    (user.role === 'admin' ||
      activeChannel.createdBy === user._id ||
      activeChannel.isDirect);

  // Wiederverwendbarer Inhalt der linken Discord-Leiste (Desktop fix + Mobile Slide-Over Drawer)
  const renderSidebarContent = () => (
    <div className="h-full flex flex-col bg-[#E2E2E2] dark:bg-[#23262C]">
      {/* Sidebar Kopfzeile */}
      <div className="px-3.5 py-3 border-b border-[#BDBDBD] dark:border-[#353942] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 font-extrabold text-sm text-[#1E1E1E] dark:text-white">
          <MessageSquare className="h-4 w-4 text-[#1473e6]" />
          <span>Kanäle &amp; Team</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              setPreselectedGroupMemberIds([]); setNewModalMode('group');
            }}
            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
            title="Neue Gruppe oder Unterhaltung starten"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="md:hidden p-1.5 rounded-lg bg-black/10 dark:bg-white/10"
            aria-label="Leiste schliessen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Schnellsuche in der linken Leiste */}
      <div className="p-2.5 border-b border-[#CCCCCC] dark:border-[#32363F] shrink-0">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-[#666666] dark:text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Kanal oder Person suchen..."
            className="w-full rounded-xl border border-[#BDBDBD] dark:border-[#424854] bg-white dark:bg-[#1B1E23] pl-8 pr-7 py-1.5 text-xs outline-none focus:border-[#1473e6]"
          />
          {sidebarSearch && (
            <button
              type="button"
              onClick={() => setSidebarSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
        {/* 1. TEAM-KANAELE MIT DISCORD-KATEGORIEN */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-2">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#949BA4]">
              Team-Kanäle ({publicChannels.length})
            </span>
            {canCreateChannels && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setCategoryManagerOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#555555] dark:text-[#9CA3AF] hover:text-[#1473e6] dark:hover:text-[#60A5FA] transition"
                  title="Kanal-Kategorien anlegen & verwalten"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Kategorien</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setNewModalCategoryId(null);
                    setNewModalMode('channel');
                  }}
                  className="text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA] hover:underline"
                >
                  + Neu
                </button>
              </div>
            )}
          </div>

          {loadingChannels ? (
            <div className="px-2 py-2 text-xs opacity-70">Lade Kanäle...</div>
          ) : (
            <div className="space-y-3">
              {/* Unkategorisierte Team-Kanaele ganz oben */}
              {uncategorizedPublicChannels.length > 0 && (
                <div className="space-y-0.5">
                  {uncategorizedPublicChannels.map((ch) => {
                    const active = ch._id === activeChannelId;
                    return (
                      <button
                        key={ch._id}
                        type="button"
                        onClick={() => {
                          setActiveChannelId(ch._id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition min-h-[42px] ${
                          active
                            ? 'bg-[#1473e6] text-white shadow-sm'
                            : 'text-[#242424] dark:text-[#DBDEE1] hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        <Hash className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'opacity-65'}`} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-sm truncate">{ch.displayName}</span>
                            {!active && (ch.unreadCount || 0) > 0 && (
                              <span className="rounded-full bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 shrink-0">
                                {ch.unreadCount}
                              </span>
                            )}
                          </div>
                          {ch.lastMessage && (
                            <div className={`text-[11px] truncate ${active ? 'text-white/80' : 'opacity-65'}`}>
                              {ch.lastMessage}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Discord-Style Kategorien (auf-/zuklappbar, Ungelesene bleiben sichtbar) */}
              {categories.map((cat) => {
                const catChannels = publicChannels.filter((c) => c.categoryId === cat.id);
                if (sq && catChannels.length === 0) return null;
                const isCollapsed = !sq && collapsedCatIds.includes(cat.id);
                const visibleInCat = isCollapsed
                  ? catChannels.filter(
                      (c) => c._id === activeChannelId || (c.unreadCount || 0) > 0
                    )
                  : catChannels;
                const unreadSum = catChannels.reduce(
                  (sum, c) => sum + (c._id === activeChannelId ? 0 : c.unreadCount || 0),
                  0
                );

                return (
                  <div key={cat.id} className="space-y-0.5">
                    <div className="flex items-center justify-between px-1.5 py-0.5 group/cat">
                      <button
                        type="button"
                        onClick={() => toggleCategoryCollapse(cat.id)}
                        className="flex items-center gap-1 min-w-0 text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#949BA4] hover:text-[#1E1E1E] dark:hover:text-white transition"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{cat.name}</span>
                        {isCollapsed && unreadSum > 0 && (
                          <span className="ml-1 rounded-full bg-rose-600 text-white text-[9.5px] font-extrabold px-1.5 py-0.2">
                            {unreadSum}
                          </span>
                        )}
                      </button>

                      {canCreateChannels && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false);
                            setNewModalCategoryId(cat.id);
                            setNewModalMode('channel');
                          }}
                          className="p-0.5 rounded text-[#5A5A5A] dark:text-[#949BA4] hover:text-[#1473e6] dark:hover:text-[#60A5FA] hover:bg-black/5 dark:hover:bg-white/10 transition"
                          title={`Neuen Kanal in „${cat.name}“ erstellen`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {visibleInCat.length > 0 ? (
                      <div className="space-y-0.5 pl-1">
                        {visibleInCat.map((ch) => {
                          const active = ch._id === activeChannelId;
                          return (
                            <button
                              key={ch._id}
                              type="button"
                              onClick={() => {
                                setActiveChannelId(ch._id);
                                setDrawerOpen(false);
                              }}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition min-h-[42px] ${
                                active
                                  ? 'bg-[#1473e6] text-white shadow-sm'
                                  : 'text-[#242424] dark:text-[#DBDEE1] hover:bg-black/5 dark:hover:bg-white/10'
                              }`}
                            >
                              <Hash className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'opacity-65'}`} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-bold text-sm truncate">{ch.displayName}</span>
                                  {!active && (ch.unreadCount || 0) > 0 && (
                                    <span className="rounded-full bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 shrink-0">
                                      {ch.unreadCount}
                                    </span>
                                  )}
                                </div>
                                {ch.lastMessage && (
                                  <div className={`text-[11px] truncate ${active ? 'text-white/80' : 'opacity-65'}`}>
                                    {ch.lastMessage}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : !isCollapsed ? (
                      <div className="px-3 py-1 text-[11px] opacity-55 italic">
                        Noch keine Kanäle in dieser Kategorie
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. PRIVATE GRUPPEN-CHATS (alle Mitglieder koennen Gruppen erstellen!) */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span
              className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#949BA4] flex items-center gap-1"
              title="Nur du und eingeladene Mitglieder können diese privaten Gruppen sehen"
            >
              <Lock className="h-3 w-3 shrink-0 opacity-80" />
              <span>Deine Privaten Gruppen ({groupChannels.length})</span>
            </span>
            {canCreatePrivateGroups && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setPreselectedGroupMemberIds([]); setNewModalMode('group');
                }}
                className="text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA] hover:underline"
              >
                + Gruppe
              </button>
            )}
          </div>

          {groupChannels.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setPreselectedGroupMemberIds([]); setNewModalMode('group');
              }}
              className="w-full px-2.5 py-2 rounded-xl border border-dashed border-[#B0B0B0] dark:border-[#424752] text-left text-xs opacity-75 hover:opacity-100 hover:border-[#1473e6] transition"
            >
              + Eigene private Gruppe erstellen
            </button>
          ) : (
            <div className="space-y-0.5">
              {groupChannels.map((ch) => {
                const active = ch._id === activeChannelId;
                const count = ch.memberCount || ch.members?.length || 0;
                return (
                  <button
                    key={ch._id}
                    type="button"
                    onClick={() => {
                      setActiveChannelId(ch._id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition min-h-[46px] ${
                      active
                        ? 'bg-[#1473e6] text-white shadow-sm'
                        : 'text-[#242424] dark:text-[#DBDEE1] hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/20' : 'bg-[#1473e6]/15'
                      }`}
                    >
                      <DiscordEmoji emoji={ch.groupIcon || '👥'} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-sm truncate">{ch.displayName}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {!active && (ch.unreadCount || 0) > 0 && (
                            <span className="rounded-full bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5">
                              {ch.unreadCount}
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              active ? 'bg-white/20 text-white' : 'bg-black/10 dark:bg-white/10 opacity-75'
                            }`}
                          >
                            {count}
                          </span>
                        </div>
                      </div>
                      <div className={`text-[11px] truncate ${active ? 'text-white/80' : 'opacity-65'}`}>
                        {ch.lastMessage || `${count} Mitglieder`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. AKTIVE DIREKTNACHRICHTEN */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#949BA4]">
              Direktnachrichten ({directChannels.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setNewModalMode('direct');
              }}
              className="text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA] hover:underline"
            >
              + Chat
            </button>
          </div>

          {directChannels.length === 0 ? (
            <div className="px-2 py-1 text-xs opacity-65">
              Tippe unten auf ein Mitglied, um direkt zu schreiben.
            </div>
          ) : (
            <div className="space-y-0.5">
              {directChannels.map((ch) => {
                const active = ch._id === activeChannelId;
                const peerOnline = isUserOnline(
                  ch.peerLastSeenAt,
                  ch.peerStatus || 'online',
                  Boolean(ch.peerIsLoggedIn)
                );
                return (
                  <button
                    key={ch._id}
                    type="button"
                    onClick={() => {
                      setActiveChannelId(ch._id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition min-h-[46px] ${
                      active
                        ? 'bg-[#1473e6] text-white shadow-sm'
                        : 'text-[#242424] dark:text-[#DBDEE1] hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <UserAvatar
                      avatarUrl={ch.peerAvatarUrl}
                      displayName={ch.displayName}
                      size="md"
                      effect={ch.peerAvatarEffect}
                      showStatusDot
                      status={ch.peerStatus || 'online'}
                      online={peerOnline}
                      ringBgClass={active ? 'ring-[#1473e6]' : 'ring-[#E2E2E2] dark:ring-[#23262C]'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-sm truncate">{ch.displayName}</span>
                        {!active && (ch.unreadCount || 0) > 0 && (
                          <span className="rounded-full bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 shrink-0">
                            {ch.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] truncate ${active ? 'text-white/80' : 'opacity-65'}`}>
                        {ch.lastMessage || `@${ch.peerUsername}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. MITGLIEDER (AUF-/ZUKLAPPBAR — ZUGEKLAPPT NUR ONLINE-USER SICHTBAR) */}
        <div>
          <button
            type="button"
            onClick={toggleMembersExpanded}
            className="w-full flex items-center justify-between px-2 py-1 mb-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition text-left"
            title={
              membersExpanded
                ? 'Zuklappen (nur Online-Mitglieder anzeigen)'
                : 'Aufklappen (alle Mitglieder anzeigen)'
            }
          >
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#949BA4] flex items-center gap-1">
              {membersExpanded || sq ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              )}
              <Users className="h-3 w-3 shrink-0" />
              <span>Mitglieder — {onlineMembersCount} online</span>
            </span>
            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-black/8 dark:bg-white/10 text-[#555555] dark:text-[#A3ABB5] shrink-0">
              {membersExpanded || sq ? `Alle (${directoryUsers.length})` : 'Nur Online'}
            </span>
          </button>

          {displayedMembers.length === 0 ? (
            <div className="px-2.5 py-1.5 text-[11px] text-[#666666] dark:text-[#949BA4]">
              {sq ? (
                'Kein Mitglied gefunden.'
              ) : (
                <button
                  type="button"
                  onClick={toggleMembersExpanded}
                  className="hover:underline text-left opacity-80"
                >
                  Aktuell niemand online • Alle {directoryUsers.length} anzeigen
                </button>
              )}
            </div>
          ) : (
          <div className="space-y-0.5">
            {displayedMembers.map((member) => {
              const online = isUserOnline(member.lastSeenAt, member.status, member.isLoggedIn);
              const busy = startingDmUserId === member._id;
              return (
                <button
                  key={member._id}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    openUserProfile(member._id, {
                      _id: member._id,
                      username: member.username,
                      displayName: member.displayName,
                      avatarUrl: member.avatarUrl,
                      avatarEffect: member.avatarEffect || null,
                      status: member.status,
                      statusMessage: member.statusMessage,
                      lastSeenAt: member.lastSeenAt,
                      isLoggedIn: member.isLoggedIn,
                    })
                  }
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-black/5 dark:hover:bg-white/10 transition min-h-[44px]"
                  title={`Profil von ${member.displayName} anzeigen`}
                >
                  <UserAvatar
                    avatarUrl={member.avatarUrl}
                    displayName={member.displayName}
                    size="sm"
                    effect={member.avatarEffect}
                    showStatusDot
                    status={member.status || 'online'}
                    online={online}
                    ringBgClass="ring-[#E2E2E2] dark:ring-[#23262C]"
                    fallbackBgClass="bg-[#363B44] text-white"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {(() => {
                        const mst = getStyledNameProps(member.avatarEffect);
                        return (
                          <span
                            className={`text-xs font-bold truncate text-[#1E1E1E] dark:text-[#ECEFF4] ${mst.className}`}
                            style={mst.style}
                          >
                            {member.displayName}
                          </span>
                        );
                      })()}
                      {member.chatMuted && (
                        <span
                          title="Im Chat stummgeschaltet"
                          className="inline-flex items-center gap-0.5 rounded bg-rose-600/20 text-rose-600 dark:text-rose-300 border border-rose-500/40 px-1 py-0.2 text-[9px] font-extrabold shrink-0"
                        >
                          <VolumeX className="h-2.5 w-2.5" /> Stumm
                        </span>
                      )}
                      {canModerateChat && (member.warningCount || 0) > 0 && (
                        <span
                          title={`${member.warningCount} Verwarnung(en)`}
                          className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/40 px-1 py-0.2 text-[9px] font-extrabold shrink-0"
                        >
                          ⚠ {member.warningCount}
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] opacity-65 truncate">
                      {busy
                        ? 'Oeffne Chat...'
                        : online
                        ? member.statusMessage || 'Online'
                        : `@${member.username}`}
                    </div>
                  </div>
                </button>
              );
            })}
            {!membersExpanded && !sq && filteredMembers.length > displayedMembers.length && (
              <button
                type="button"
                onClick={toggleMembersExpanded}
                className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#5A5A5A] dark:text-[#949BA4] hover:text-[#1473e6] dark:hover:text-[#60A5FA] hover:bg-black/5 dark:hover:bg-white/5 text-left transition"
              >
                + {filteredMembers.length - displayedMembers.length} weitere (offline) anzeigen
              </button>
            )}
          </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full flex-1 min-h-0 rounded-2xl bg-[#EDEDED] dark:bg-[#2B2E35] border border-[#B8B8B8] dark:border-[#3F444E] shadow-sm overflow-hidden flex relative">
      {/* DESKTOP LINKE DISCORD-LEISTE (>= md immer sichtbar) */}
      <aside className="hidden md:flex w-72 lg:w-76 shrink-0 border-r border-[#BDBDBD] dark:border-[#3A3F48] flex-col">
        {renderSidebarContent()}
      </aside>

      {/* HANDY LINKER SLIDE-OVER DRAWER (< md, aufziehbar per Menue-Button links oben!) */}
      {drawerOpen && (
        <div
          data-no-page-swipe="true"
          className="md:hidden fixed inset-0 z-50 flex"
        >
          <div className="w-[82vw] max-w-[320px] h-full shadow-2xl border-r border-[#3F444E] overflow-hidden pt-safe pb-safe bg-[#E2E2E2] dark:bg-[#23262C]">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      {/* RECHTE HAUPTSPALTE: DISCORD-STYLE CHATVERLAUF */}
      <section className="flex-1 min-w-0 flex flex-col relative bg-[#F5F6F8] dark:bg-[#2B2E35]">
        {!activeChannel ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-[#666666] dark:text-[#9CA3AF]">
            <MessageSquare className="h-10 w-10 opacity-40" />
            <p>Wähle einen Kanal oder ein Mitglied zum Schreiben aus.</p>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden rounded-xl bg-[#1473e6] text-white px-4 py-2.5 text-sm font-extrabold"
            >
              Kanäle &amp; Team öffnen
            </button>
          </div>
        ) : (
          <>
            {/* DISCORD CHAT-HEADER */}
            <div className="px-2.5 sm:px-4 py-2.5 border-b border-[#C4C4C4] dark:border-[#383C45] bg-[#E8E9EC] dark:bg-[#24272D] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {/* Handy: Linke Kanal-/Benutzerleiste oeffnen */}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="md:hidden relative inline-flex items-center justify-center h-10 w-10 rounded-xl bg-black/5 dark:bg-white/10 active:bg-black/15 shrink-0"
                  aria-label="Kanaele und Benutzer oeffnen"
                  title="Kanäle & Benutzer"
                >
                  <Menu className="h-5 w-5" />
                  {channels.length > 1 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1473e6] text-white text-[10px] font-extrabold flex items-center justify-center">
                      {channels.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="flex items-center gap-2.5 min-w-0 text-left md:cursor-default"
                >
                  {activeChannel.isDirect ? (
                    <UserAvatar
                      avatarUrl={activeChannel.peerAvatarUrl}
                      displayName={activeChannel.displayName}
                      size="md"
                      effect={activeChannel.peerAvatarEffect}
                      showStatusDot
                      status={activeChannel.peerStatus || 'online'}
                      online={isUserOnline(
                        activeChannel.peerLastSeenAt,
                        activeChannel.peerStatus || 'online',
                        Boolean(activeChannel.peerIsLoggedIn)
                      )}
                      ringBgClass="ring-[#E8E9EC] dark:ring-[#24272D]"
                      fallbackBgClass="bg-[#1473e6] text-white"
                    />
                  ) : isActiveGroup ? (
                    <div className="h-9 w-9 rounded-xl bg-[#1473e6]/15 flex items-center justify-center shrink-0">
                      <DiscordEmoji emoji={activeChannel.groupIcon || '👥'} className="h-6 w-6" />
                    </div>
                  ) : (
                    <div className="h-9 w-9 rounded-xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                      <Hash className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <h2 className="font-extrabold text-sm sm:text-base text-[#141414] dark:text-white truncate leading-tight">
                      {activeChannel.isDirect || isActiveGroup
                        ? activeChannel.displayName
                        : `#${activeChannel.displayName}`}
                    </h2>
                    <p className="text-[11px] text-[#555555] dark:text-[#9CA3AF] truncate leading-tight">
                      {activeChannel.isDirect
                        ? activeChannel.peerStatusMessage || `@${activeChannel.peerUsername}`
                        : isActiveGroup
                        ? activeChannel.description ||
                          `${activeChannel.memberCount || activeChannel.members.length} Mitglieder${
                            activeChannel.memberDetails && activeChannel.memberDetails.length > 0
                              ? ` • ${activeChannel.memberDetails
                                  .slice(0, 4)
                                  .map((m) => m.displayName)
                                  .join(', ')}`
                              : ''
                          }`
                        : activeChannel.description || 'Öffentlicher Team-Kanal'}
                    </p>
                  </div>
                </button>
              </div>

              {/* Rechte Aktionen: Gruppe-Mitglieder, Suche, Angepinnt, Aktualisieren, Loeschen */}
              <div className="flex items-center gap-1 shrink-0">
                {activeChannel.isDirect && (() => {
                  const peerId = activeChannel.members.find((mid) => mid !== user._id);
                  if (!peerId) return null;
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        openUserProfile(peerId, {
                          _id: peerId,
                          username: activeChannel.peerUsername,
                          displayName: activeChannel.displayName,
                          avatarUrl: activeChannel.peerAvatarUrl,
                          avatarEffect: activeChannel.peerAvatarEffect || null,
                          status: activeChannel.peerStatus,
                          statusMessage: activeChannel.peerStatusMessage,
                          lastSeenAt: activeChannel.peerLastSeenAt,
                          isLoggedIn: activeChannel.peerIsLoggedIn,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1473e6]/15 hover:bg-[#1473e6]/25 text-[#1473e6] dark:text-[#93C5FD] text-xs font-extrabold transition"
                      title={`Profil von ${activeChannel.displayName} anzeigen`}
                    >
                      <Info className="h-4 w-4" />
                      <span className="hidden sm:inline">Profil</span>
                    </button>
                  );
                })()}
                {!activeChannel.isDirect && !isActiveGroup && (canCreateChannels || canClearChannels || canDeleteGlobalChannels) && (
                  <button
                    type="button"
                    onClick={() => setChannelSettingsOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1473e6]/15 hover:bg-[#1473e6]/25 text-[#1473e6] dark:text-[#93C5FD] text-xs font-extrabold transition"
                    title={
                      user.role === 'admin'
                        ? 'Kanal umbenennen, Kategorie ändern oder Verlauf säubern'
                        : 'Kanal umbenennen & Kategorie ändern'
                    }
                  >
                    <Settings2 className="h-4 w-4" />
                    <span className="hidden sm:inline">Kanal</span>
                  </button>
                )}
                {isActiveGroup && (
                  <button
                    type="button"
                    onClick={() => setGroupSettingsOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1473e6]/15 hover:bg-[#1473e6]/25 text-[#1473e6] dark:text-[#93C5FD] text-xs font-extrabold transition"
                    title="Gruppen-Mitglieder & Einstellungen"
                  >
                    <Users className="h-4 w-4" />
                    <span>{activeChannel.memberCount || activeChannel.members.length}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setChatSearchOpen((v) => !v);
                    if (chatSearchOpen) setChatSearchQuery('');
                  }}
                  className={`p-2 rounded-xl transition ${
                    chatSearchOpen || chatSearchQuery
                      ? 'bg-[#1473e6] text-white'
                      : 'text-[#444444] dark:text-[#B5BAC1] hover:bg-black/10 dark:hover:bg-white/10'
                  }`}
                  title="Im Chat suchen"
                  aria-label="Im Chat suchen"
                >
                  <Search className="h-4 w-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPinsOpen((v) => !v)}
                    className={`relative p-2 rounded-xl transition ${
                      pinsOpen || pinnedMessages.length > 0
                        ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                        : 'text-[#444444] dark:text-[#B5BAC1] hover:bg-black/10 dark:hover:bg-white/10'
                    }`}
                    title="Angepinnte Nachrichten"
                    aria-label="Angepinnte Nachrichten"
                  >
                    <Pin className="h-4 w-4" />
                    {pinnedMessages.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9.5px] font-extrabold flex items-center justify-center">
                        {pinnedMessages.length}
                      </span>
                    )}
                  </button>

                  {pinsOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setPinsOpen(false)} />
                      <div className="absolute right-0 mt-2 w-[88vw] max-w-sm max-h-[65vh] rounded-2xl bg-[#EDEDED] dark:bg-[#23262C] border border-[#A8A8A8] dark:border-[#444A54] shadow-2xl overflow-hidden flex flex-col z-50">
                        <div className="px-4 py-3 bg-[#DFDFDF] dark:bg-[#1B1E23] border-b border-[#BDBDBD] dark:border-[#363B44] flex items-center justify-between">
                          <span className="text-xs font-extrabold flex items-center gap-1.5">
                            <Pin className="h-3.5 w-3.5 text-amber-500" />
                            Angepinnte Nachrichten ({pinnedMessages.length})
                          </span>
                          <button onClick={() => setPinsOpen(false)} className="p-1 rounded-lg hover:bg-black/10">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="overflow-y-auto divide-y divide-[#D4D4D4] dark:divide-[#353942] p-2 space-y-1">
                          {pinnedMessages.length === 0 ? (
                            <p className="p-4 text-center text-xs opacity-70">
                              Noch keine Nachrichten angepinnt. Tippe auf eine Nachricht, um sie anzupinnen.
                            </p>
                          ) : (
                            pinnedMessages.map((pm) => (
                              <div key={pm._id} className="p-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 space-y-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-bold">{pm.senderDisplayName}</span>
                                  <span className="opacity-65">{formatDiscordTimestamp(pm.createdAt)}</span>
                                </div>
                                <p className="text-xs line-clamp-2 opacity-90">
                                  {pm.content || (pm.gifUrl ? '🎞️ GIF' : `📎 ${pm.attachedNodeName}`)}
                                </p>
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPinsOpen(false);
                                      jumpToMessage(pm._id);
                                    }}
                                    className="text-[11px] font-bold text-[#1473e6] dark:text-[#60A5FA] hover:underline"
                                  >
                                    Zur Nachricht springen
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePin(pm._id)}
                                    className="text-[11px] font-semibold text-rose-500 hover:underline ml-auto"
                                  >
                                    Lösen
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
                  type="button"
                  onClick={() => void loadMessages(activeChannel._id, false)}
                  className="hidden sm:inline-flex p-2 rounded-xl text-[#444444] dark:text-[#B5BAC1] hover:bg-black/10 dark:hover:bg-white/10"
                  title="Aktualisieren"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingMessages ? 'animate-spin' : ''}`} />
                </button>

                {canDeleteActiveChannel && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteChannel(activeChannel)}
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/15"
                    title="Kanal oder Chat loeschen"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* IN-CHAT SUCHLEISTE (wie bei Discord) */}
            {chatSearchOpen && (
              <div className="px-3 py-2 bg-[#E2E4E8] dark:bg-[#1F2227] border-b border-[#C4C4C4] dark:border-[#353942] flex items-center gap-2 shrink-0">
                <Search className="h-4 w-4 text-[#1473e6] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  placeholder="Nachrichten in diesem Chat durchsuchen..."
                  className="flex-1 bg-transparent text-xs sm:text-sm outline-none"
                />
                {chatSearchQuery && (
                  <span className="text-[11px] font-bold opacity-75 shrink-0">
                    {visibleMessages.length} Treffer
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setChatSearchOpen(false);
                    setChatSearchQuery('');
                  }}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {(() => {
              const unreadWarnings = getUnacknowledgedWarnings(myModeration.warnings);
              if (unreadWarnings.length === 0) return null;
              return (
                <div className="mx-3 sm:mx-4 mt-2.5 rounded-2xl bg-orange-500/15 border-2 border-orange-500/70 px-3.5 py-2.5 text-xs text-orange-950 dark:text-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 shadow-sm">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-extrabold">
                        Admin-Verwarnung{unreadWarnings.length > 1 ? `en (${unreadWarnings.length})` : ''} im Team-Chat
                      </div>
                      {unreadWarnings.slice(0, 2).map((w) => (
                        <div key={w.id} className="text-[11.5px]">
                          <strong>{w.issuedByName}:</strong> „{w.reason}“
                        </div>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={ackBusy}
                    onClick={() => void handleAcknowledgeWarnings()}
                    className="rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold px-3.5 py-1.5 text-xs shrink-0 self-end sm:self-center shadow-sm transition"
                  >
                    {ackBusy ? 'Quittiert...' : 'Verstanden'}
                  </button>
                </div>
              );
            })()}

            {error && (
              <div className="mx-3 mt-2 rounded-xl bg-rose-500/15 border border-rose-500/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2 shrink-0">
                <span className="font-semibold">{error}</span>
                <button type="button" onClick={() => setError(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* DISCORD NACHRICHTEN-FEED (linksbuendig, volle Breite, Gruppierung & Reply-Linie!) */}
            <div key={activeChannel._id} className="flex-1 overflow-y-auto px-2.5 sm:px-5 py-3 space-y-0.5">
              {loadingMessages && visibleMessages.length === 0 ? (
                <div className="py-12 text-center text-xs opacity-65">Lade Nachrichten...</div>
              ) : visibleMessages.length === 0 ? (
                <div className="py-14 text-center space-y-2">
                  <div className="h-14 w-14 mx-auto rounded-2xl bg-[#1473e6]/15 text-[#1473e6] flex items-center justify-center">
                    {activeChannel.isDirect ? <MessageSquare className="h-7 w-7" /> : <Hash className="h-7 w-7" />}
                  </div>
                  <div className="text-base font-extrabold">
                    {chatSearchQuery
                      ? `Keine Treffer für „${chatSearchQuery}“`
                      : activeChannel.isDirect
                      ? `Direktnachricht mit ${activeChannel.displayName}`
                      : isActiveGroup
                      ? `Willkommen in der Gruppe „${activeChannel.displayName}“!`
                      : `Willkommen in #${activeChannel.displayName}!`}
                  </div>
                  <p className="text-xs opacity-70 max-w-xs mx-auto">
                    Schreibe die erste Nachricht, schicke ein Foto vom Stall oder tippe unten auf GIF!
                  </p>
                </div>
              ) : (
                visibleMessages.map((msg, index) => {
                  const prevMsg = index > 0 ? visibleMessages[index - 1] : null;
                  const msgDayKey = new Date(msg.createdAt).toDateString();
                  const prevDayKey = prevMsg ? new Date(prevMsg.createdAt).toDateString() : null;
                  const showDateDivider = msgDayKey !== prevDayKey;

                  // Discord-Gruppierung: Gleicher Absender innerhalb 5 Min ohne Zitat-Antwort -> kompakt!
                  const timeDiffMs = prevMsg
                    ? new Date(msg.createdAt).getTime() - new Date(prevMsg.createdAt).getTime()
                    : Infinity;
                  const isCompactGroup =
                    !showDateDivider &&
                    !msg.replyTo &&
                    Boolean(prevMsg) &&
                    prevMsg?.senderId === msg.senderId &&
                    timeDiffMs < 5 * 60 * 1000;

                  const isMine = msg.senderId === user._id;
                  const canDelete = isMine || canModerateChat;
                  const isHighlighted = highlightedMsgId === msg._id;
                  const roleTag = getSystemChatBadge(msg.senderRole, msg.senderRoleLabel, msg.senderRoleColor, msg.senderIsChild);
                  const customBadges = msg.senderCustomRoles || [];

                  const attachmentInfo: ChatAttachmentInfo | null =
                    msg.attachedNodeId && msg.attachedNodeName
                      ? {
                          nodeId: msg.attachedNodeId,
                          name: msg.attachedNodeName,
                          mimeType: msg.attachedNodeMimeType || 'application/octet-stream',
                          size: msg.attachedNodeSize || 0,
                          version: msg.attachedNodeVersion || 1,
                        }
                      : null;

                  return (
                    <React.Fragment key={msg._id}>
                      {/* Discord Tages-Trennlinie */}
                      {showDateDivider && (
                        <div className="flex items-center gap-3 py-3 select-none">
                          <div className="flex-1 h-px bg-[#C8CBD0] dark:bg-[#3B3F49]" />
                          <span className="text-[11px] font-bold text-[#5A5A5A] dark:text-[#949BA4]">
                            {new Date(msg.createdAt).toLocaleDateString('de-DE', {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </span>
                          <div className="flex-1 h-px bg-[#C8CBD0] dark:bg-[#3B3F49]" />
                        </div>
                      )}

                      <div
                        id={`chat-msg-${msg._id}`}
                        onClick={() => {
                          if (window.innerWidth < 768) {
                            setMobileActionMsg(msg);
                          }
                        }}
                        className={`group relative rounded-xl px-2 sm:px-3 transition ${
                          isCompactGroup ? 'py-0.5' : 'pt-2.5 pb-1 mt-1'
                        } ${
                          isHighlighted
                            ? 'bg-amber-400/20 ring-2 ring-amber-400'
                            : msg.pinned
                            ? 'bg-amber-500/[0.06] hover:bg-amber-500/[0.11]'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {/* DESKTOP FLOATING DISCORD ACTION BAR (beim Hover) */}
                        <div className="hidden md:flex items-center gap-0.5 absolute -top-3.5 right-2 rounded-xl bg-[#EDEDED] dark:bg-[#1E2126] border border-[#BDBDBD] dark:border-[#404550] shadow-lg px-1 py-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition z-20">
                          {QUICK_REACTIONS.slice(0, 4).map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleReaction(msg._id, em);
                              }}
                              className="h-8 w-8 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center"
                              title={`Mit ${em} reagieren`}
                            >
                              <DiscordEmoji emoji={em} className="h-5 w-5" />
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReactPickerMsgId(reactPickerMsgId === msg._id ? null : msg._id);
                            }}
                            className="h-7 w-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-[#555555] dark:text-[#B5BAC1]"
                            title="Mehr Emojis"
                          >
                            <Smile className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReplyTarget(msg);
                              inputRef.current?.focus();
                            }}
                            className="h-7 w-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-[#555555] dark:text-[#B5BAC1]"
                            title="Antworten"
                          >
                            <Reply className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleTogglePin(msg._id);
                            }}
                            className={`h-7 w-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center ${
                              msg.pinned ? 'text-amber-500' : 'text-[#555555] dark:text-[#B5BAC1]'
                            }`}
                            title={msg.pinned ? 'Anpinnen aufheben' : 'Anpinnen'}
                          >
                            {msg.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                          </button>
                          {isMine && !myModeration.isMuted && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditMessage(msg);
                              }}
                              className="h-7 w-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-[#555555] dark:text-[#B5BAC1] hover:text-[#1473e6]"
                              title="Nachricht bearbeiten"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteMessage(msg._id);
                              }}
                              className="h-7 w-7 rounded-lg hover:bg-rose-500/15 text-rose-500 flex items-center justify-center"
                              title="Nachricht loeschen"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        {/* DISCORD REPLY-VERBINDUNGSLINIE (┌─ Name Vorschau) */}
                        {msg.replyTo && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              jumpToMessage(msg.replyTo!.messageId);
                            }}
                            className="mb-1 ml-5 flex items-center gap-2 text-left text-xs text-[#5A5A5A] dark:text-[#B5BAC1] hover:text-[#1473e6] dark:hover:text-white max-w-full"
                          >
                            <span className="w-5 h-3 border-l-2 border-t-2 border-[#9CA3AF] dark:border-[#5C626E] rounded-tl-md shrink-0 mt-1.5" />
                            <span className="font-bold text-[#1473e6] dark:text-[#60A5FA] shrink-0">
                              @{msg.replyTo.senderDisplayName}
                            </span>
                            <span className="truncate opacity-85">
                              {msg.replyTo.contentPreview ||
                                (msg.replyTo.hasGif
                                  ? '🎞️ GIF'
                                  : msg.replyTo.attachedNodeName
                                  ? `📎 ${msg.replyTo.attachedNodeName}`
                                  : 'Nachricht')}
                            </span>
                          </button>
                        )}

                        <div className="flex items-start gap-3">
                          {/* Linke Avatar-Spalte (40px, genau wie bei Discord) */}
                          {isCompactGroup ? (
                            <div className="w-10 shrink-0 text-[10px] text-right pr-1 pt-1 opacity-0 group-hover:opacity-60 select-none font-mono">
                              {new Date(msg.createdAt).toLocaleTimeString('de-DE', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openUserProfile(msg.senderId, {
                                  _id: msg.senderId,
                                  username: msg.senderUsername,
                                  displayName: msg.senderDisplayName,
                                  avatarUrl: msg.senderAvatarUrl,
                                  avatarEffect: msg.senderAvatarEffect || null,
                                  role: msg.senderRole,
                                  roleLabel: msg.senderRoleLabel,
                                  roleColor: msg.senderRoleColor,
                                });
                              }}
                              className="shrink-0 mt-0.5 rounded-full hover:ring-2 hover:ring-[#1473e6] active:scale-95 transition cursor-pointer"
                              title={`Profil von ${msg.senderDisplayName} anzeigen`}
                            >
                              <UserAvatar
                                avatarUrl={msg.senderAvatarUrl}
                                displayName={msg.senderDisplayName}
                                size="lg"
                                effect={msg.senderAvatarEffect}
                                fallbackBgClass="bg-[#1473e6] text-white"
                              />
                            </button>
                          )}

                          {/* Rechte Inhalts-Spalte (volle Breite!) */}
                          <div className="min-w-0 flex-1 space-y-1">
                            {!isCompactGroup && (
                              <div className="flex items-center flex-wrap gap-1.5 leading-tight">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openUserProfile(msg.senderId, {
                                      _id: msg.senderId,
                                      username: msg.senderUsername,
                                      displayName: msg.senderDisplayName,
                                      avatarUrl: msg.senderAvatarUrl,
                                      avatarEffect: msg.senderAvatarEffect || null,
                                      role: msg.senderRole,
                                      roleLabel: msg.senderRoleLabel,
                                      roleColor: msg.senderRoleColor,
                                    });
                                  }}
                                  style={getStyledNameProps(msg.senderAvatarEffect).style}
                                  className={`font-extrabold text-[16px] sm:text-[15.5px] hover:underline cursor-pointer text-left ${
                                    getStyledNameProps(msg.senderAvatarEffect).className
                                  } ${
                                    isMine
                                      ? 'text-[#1473e6] dark:text-[#7CC4FA]'
                                      : 'text-[#141414] dark:text-white'
                                  }`}
                                  title={`Profil von ${msg.senderDisplayName} anzeigen`}
                                >
                                  {msg.senderDisplayName}
                                </button>
                                {roleTag && (
                                  <span
                                    style={getRoleBadgeStyle(roleTag.colorHex)}
                                    className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded border tracking-wide shadow-sm"
                                  >
                                    {roleTag.label}
                                  </span>
                                )}
                                {customBadges.map((cb) => (
                                  <span
                                    key={`${msg._id}_cb_${cb.id}`}
                                    style={getRoleBadgeStyle(cb.colorHex)}
                                    className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded border tracking-wide shadow-sm"
                                  >
                                    {cb.name}
                                  </span>
                                ))}
                                <span className="text-[11px] text-[#666666] dark:text-[#949BA4] font-medium">
                                  {formatDiscordTimestamp(msg.createdAt)}
                                </span>
                                {msg.pinned && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                    <Pin className="h-3 w-3" /> Angepinnt
                                  </span>
                                )}
                              </div>
                            )}

                            {editingMsgId === msg._id ? (
                              <div
                                className="space-y-1.5 pt-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="rounded-xl border-2 border-[#1473e6] bg-white dark:bg-[#1B1E23] px-3 py-1.5">
                                  <DiscordChatComposerInput
                                    value={editDraft}
                                    onChange={setEditDraft}
                                    autoFocus
                                    onSubmit={() => void handleSaveEdit(msg._id)}
                                    onEscape={cancelEditMessage}
                                    maxHeightClass="max-h-48"
                                    placeholder="Nachricht bearbeiten..."
                                  />
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <span className="opacity-70 hidden sm:inline">
                                    Enter zum Speichern • Esc zum Abbrechen
                                  </span>
                                  <div className="flex items-center gap-1.5 ml-auto">
                                    <button
                                      type="button"
                                      disabled={savingEdit}
                                      onClick={cancelEditMessage}
                                      className="rounded-lg border border-[#B0B0B0] dark:border-[#4B505D] px-2.5 py-1 font-semibold hover:bg-black/5 dark:hover:bg-white/10"
                                    >
                                      Abbrechen
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingEdit || !editDraft.trim()}
                                      onClick={() => void handleSaveEdit(msg._id)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-3 py-1 font-extrabold shadow-sm"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      <span>{savingEdit ? 'Speichert...' : 'Speichern'}</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              msg.content && (
                                <div>
                                  <ChatMessageRichContent content={msg.content} isMine={isMine} />
                                  {msg.editedAt && (
                                    <span
                                      title={`Bearbeitet am ${formatDiscordTimestamp(msg.editedAt)}`}
                                      className="inline-block text-[10px] text-[#666666] dark:text-[#949BA4] italic mt-0.5 select-none"
                                    >
                                      (bearbeitet)
                                    </span>
                                  )}
                                </div>
                              )
                            )}

                            {/* GIF-Anzeige im Discord-Look */}
                            {msg.gifUrl && (
                              <div className="pt-1">
                                <div className="inline-block rounded-2xl overflow-hidden border border-black/15 dark:border-white/10 bg-[#1B1E23] shadow-sm max-w-[300px] sm:max-w-[340px]">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={msg.gifUrl}
                                    alt={msg.gifTitle || 'GIF'}
                                    loading="lazy"
                                    className="max-h-60 w-auto max-w-full object-contain block"
                                  />
                                </div>
                              </div>
                            )}

                            {/* Cloud-Datei / Foto Anhang */}
                            {attachmentInfo && (
                              <div className="pt-1 max-w-md" onClick={(e) => e.stopPropagation()}>
                                <ChatAttachmentCard
                                  attachment={attachmentInfo}
                                  isMine={false}
                                  onOpenPreview={(att) =>
                                    setPreviewNode({
                                      _id: att.nodeId,
                                      name: att.name,
                                      type: 'file',
                                      ownerId: msg.senderId,
                                      parentId: null,
                                      ancestors: [],
                                      mimeType: att.mimeType || 'application/octet-stream',
                                      size: att.size ?? 0,
                                      version: att.version ?? 1,
                                      createdAt: msg.createdAt,
                                      updatedAt: msg.createdAt,
                                    })
                                  }
                                />
                              </div>
                            )}

                            {/* Discord Reaktions-Pills */}
                            {msg.reactions && msg.reactions.length > 0 && (
                              <div
                                className="flex flex-wrap items-center gap-1 pt-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {msg.reactions.map((r) => {
                                  const reactedByMe = r.userIds.includes(user._id);
                                  return (
                                    <button
                                      key={r.emoji}
                                      type="button"
                                      onClick={() => void handleToggleReaction(msg._id, r.emoji)}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold border transition ${
                                        reactedByMe
                                          ? 'bg-[#1473e6]/20 border-[#1473e6] text-[#1473e6] dark:text-[#93C5FD]'
                                          : 'bg-black/5 dark:bg-[#22252B] border-black/10 dark:border-white/10 hover:border-[#1473e6]/60'
                                      }`}
                                    >
                                      <DiscordEmoji emoji={r.emoji} className="h-[18px] w-[18px]" />
                                      <span>{r.userIds.length}</span>
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactPickerMsgId(reactPickerMsgId === msg._id ? null : msg._id)
                                  }
                                  className="inline-flex items-center justify-center h-6 w-6 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/15 text-[#666666] dark:text-[#9CA3AF]"
                                  title="Reaktion hinzufuegen"
                                >
                                  <Smile className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Dezenter Mehr-Button auf Mobil fuer schnelle Aktionen */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMobileActionMsg(msg);
                            }}
                            className="md:hidden p-1 rounded-lg opacity-45 active:opacity-100 shrink-0"
                            aria-label="Nachricht-Aktionen"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Emoji-Reaktions-Picker fuer diese Nachricht */}
                        {reactPickerMsgId === msg._id && (
                          <div className="relative" onClick={(e) => e.stopPropagation()}>
                            <EmojiPickerPopover
                              onSelect={(em) => void handleToggleReaction(msg._id, em)}
                              onClose={() => setReactPickerMsgId(null)}
                            />
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ANTWORT- ODER ANHANG-VORSCHAULEISTE UEBER DER EINGABE */}
            {replyTarget && (
              <div className="mx-2.5 sm:mx-4 mb-1.5 px-3 py-2 rounded-xl bg-[#E2E4E8] dark:bg-[#22252B] border border-[#BDBDBD] dark:border-[#3E434E] flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Reply className="h-3.5 w-3.5 text-[#1473e6] shrink-0" />
                  <span className="truncate">
                    Antwort an <strong>{replyTarget.senderDisplayName}</strong>:{' '}
                    <span className="opacity-75">
                      {replyTarget.content
                        ? replyTarget.content.slice(0, 70)
                        : replyTarget.gifUrl
                        ? '🎞️ GIF'
                        : `📎 ${replyTarget.attachedNodeName}`}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {attachedFile && (
              <div className="mx-2.5 sm:mx-4 mb-1.5 px-3 py-2 rounded-xl bg-[#1473e6]/15 border border-[#1473e6]/50 flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="h-3.5 w-3.5 text-[#1473e6] shrink-0" />
                  <span className="font-bold truncate">{attachedFile.file.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  className="p-1 rounded-lg hover:bg-black/10 shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* @ERWAEHNUNG VORSCHLAGSLEISTE */}
            {mentionSuggestions.length > 0 && (
              <div className="mx-2.5 sm:mx-4 mb-1.5 rounded-xl bg-[#EDEDED] dark:bg-[#22252B] border border-[#BDBDBD] dark:border-[#424854] shadow-lg p-1.5 flex flex-wrap gap-1 shrink-0">
                {mentionSuggestions.map((ms) => (
                  <button
                    key={ms.handle}
                    type="button"
                    onClick={() => applyMention(ms.handle)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#2E323B] hover:bg-[#1473e6] hover:text-white text-xs font-bold border border-[#CCCCCC] dark:border-[#444A54] transition"
                  >
                    @{ms.handle}
                  </button>
                ))}
              </div>
            )}

            {/* DISCORD UNTERE PILL-EINGABELEISTE (+ | Textfeld | GIF | Emoji | Senden) */}
            <form
              onSubmit={handleSend}
              className="px-2 sm:px-4 pb-2.5 pt-1.5 bg-[#E8E9EC] dark:bg-[#24272D] border-t border-[#C4C4C4] dark:border-[#383C45] relative shrink-0"
            >
              {/* Versteckter Direkt-Foto/Datei-Input fuer das Handy */}
              <input
                ref={quickPhotoInputRef}
                type="file"
                accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleQuickPhotoUpload(f);
                }}
              />

              {/* "+" Anhang-Schnellmenue */}
              {attachMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setAttachMenuOpen(false)} />
                  <div className="absolute bottom-16 left-2 sm:left-4 w-64 rounded-2xl bg-[#EDEDED] dark:bg-[#23262C] border border-[#A8A8A8] dark:border-[#444A54] shadow-2xl p-2 space-y-1 z-50">
                    <button
                      type="button"
                      onClick={() => quickPhotoInputRef.current?.click()}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-xs font-bold text-left"
                    >
                      <ImageIcon className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>Foto oder Datei vom Gerät</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setAttachOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-xs font-bold text-left"
                    >
                      <FolderOpen className="h-4 w-4 text-[#1473e6] shrink-0" />
                      <span>Aus Cloud-Dateien wählen</span>
                    </button>
                  </div>
                </>
              )}

              {/* Desktop: schwebender Emoji- & GIF-Picker ueber der Eingabeleiste */}
              {!isMobileViewport && pickerMode === 'emoji' && (
                <EmojiPickerPopover
                  variant="floating"
                  onSelect={(em) => {
                    if (inputRef.current) {
                      inputRef.current.insertText(em, { focus: true });
                    } else {
                      setDraft((prev) => `${prev}${em}`);
                    }
                  }}
                  onSwitchToGif={() => setPickerMode('gif')}
                  onClose={() => setPickerMode('none')}
                />
              )}

              {!isMobileViewport && pickerMode === 'gif' && (
                <GifPickerPopover
                  variant="floating"
                  isAdmin={user.role === 'admin'}
                  onSelectGif={(url, title) => void handleSendGif(url, title)}
                  onSwitchToEmoji={() => setPickerMode('emoji')}
                  onClose={() => setPickerMode('none')}
                />
              )}

              {myModeration.isMuted ? (
                <div className="rounded-2xl bg-rose-500/15 border-2 border-rose-500/60 px-4 py-3 flex items-center gap-3 text-xs text-rose-900 dark:text-rose-200">
                  <div className="h-9 w-9 rounded-full bg-rose-600/20 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                    <VolumeX className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold">
                      Du wurdest im Chat stummgeschaltet ({formatMuteUntilDe(myModeration.mutedUntil)})
                    </div>
                    <div className="text-[11px] opacity-90 mt-0.5">
                      {myModeration.muteReason
                        ? `Grund: „${myModeration.muteReason}“`
                        : 'Du kannst derzeit keine Nachrichten im Chat eingeben oder senden.'}
                      {myModeration.mutedByName ? ` • Admin: ${myModeration.mutedByName}` : ''}
                    </div>
                  </div>
                </div>
              ) : (
              <div className="flex items-end gap-1.5 sm:gap-2">
                {/* Runder "+" Button (wie Discord links) */}
                <button
                  type="button"
                  disabled={uploadingQuickPhoto}
                  onClick={() => {
                    setPickerMode('none');
                    setAttachMenuOpen((v) => !v);
                  }}
                  className="h-10 w-10 rounded-full bg-[#D4D6DC] dark:bg-[#353942] hover:bg-[#1473e6] hover:text-white text-[#2E3238] dark:text-[#E5E7EB] flex items-center justify-center shrink-0 transition"
                  title="Foto oder Datei senden"
                  aria-label="Foto oder Datei anhaengen"
                >
                  <Plus className={`h-5 w-5 transition-transform ${attachMenuOpen ? 'rotate-45' : ''}`} />
                </button>

                {/* Zentrale Discord Pill mit Auto-Grow Twemoji-Textfeld + GIF + Emoji */}
                <div className="flex-1 min-w-0 flex items-end gap-1.5 rounded-3xl bg-white dark:bg-[#1B1E23] border border-[#B8B8B8] dark:border-[#3E434E] focus-within:border-[#1473e6] px-3.5 py-1.5 transition">
                  <DiscordChatComposerInput
                    ref={inputRef}
                    value={draft}
                    onChange={setDraft}
                    maxHeightClass="max-h-[180px]"
                    onFocus={() => {
                      if (isMobileViewport && pickerMode !== 'none') {
                        setPickerMode('none');
                      }
                    }}
                    onSubmit={() => void handleSend()}
                    onArrowUpWhenEmpty={() => {
                      if (editingMsgId) return;
                      const lastOwn = [...visibleMessages]
                        .reverse()
                        .find((m) => m.senderId === user._id && Boolean(m.content));
                      if (lastOwn) {
                        startEditMessage(lastOwn);
                      }
                    }}
                    placeholder={
                      activeChannel.isDirect
                        ? `Nachricht an @${activeChannel.displayName}...`
                        : isActiveGroup
                        ? `Nachricht an Gruppe „${activeChannel.displayName}“...`
                        : `Nachricht an #${activeChannel.displayName}...`
                    }
                  />

                  {/* GIF Button (wie bei Discord: tauscht auf dem Handy gegen die Tastatur) */}
                  <button
                    type="button"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      if (pickerMode === 'gif') {
                        setPickerMode('none');
                        if (isMobileViewport) {
                          window.setTimeout(() => inputRef.current?.focus(), 20);
                        }
                      } else {
                        if (isMobileViewport) inputRef.current?.blur();
                        setPickerMode('gif');
                      }
                    }}
                    className={`h-8 px-2 rounded-lg text-[11px] font-black tracking-wide shrink-0 transition border mb-0.5 ${
                      pickerMode === 'gif'
                        ? 'bg-[#1473e6] text-white border-[#1473e6]'
                        : 'bg-black/5 dark:bg-white/10 border-black/15 dark:border-white/15 text-[#333333] dark:text-[#E5E7EB] hover:border-[#1473e6]'
                    }`}
                    title="GIF senden"
                  >
                    GIF
                  </button>

                  {/* Emoji / Tastatur Umschalt-Button (wie bei Discord!) */}
                  <button
                    type="button"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      if (pickerMode === 'emoji') {
                        setPickerMode('none');
                        if (isMobileViewport) {
                          window.setTimeout(() => inputRef.current?.focus(), 20);
                        }
                      } else {
                        if (isMobileViewport) inputRef.current?.blur();
                        setPickerMode('emoji');
                      }
                    }}
                    className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition mb-0.5 ${
                      pickerMode === 'emoji'
                        ? 'bg-[#1473e6] text-white'
                        : 'text-[#555555] dark:text-[#B5BAC1] hover:bg-black/10 dark:hover:bg-white/10'
                    }`}
                    title={
                      isMobileViewport && pickerMode === 'emoji'
                        ? 'Zur Tastatur wechseln'
                        : 'Emoji einfügen'
                    }
                    aria-label={
                      isMobileViewport && pickerMode === 'emoji'
                        ? 'Zur Tastatur wechseln'
                        : 'Emoji einfügen'
                    }
                  >
                    {isMobileViewport && pickerMode === 'emoji' ? (
                      <Keyboard className="h-5 w-5" />
                    ) : (
                      <Smile className="h-5 w-5" />
                    )}
                  </button>
                </div>

                {/* Senden-Button */}
                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !attachedFile)}
                  className="h-10 w-10 rounded-full bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-45 text-white flex items-center justify-center shrink-0 shadow-sm transition"
                  title="Senden"
                  aria-label="Nachricht senden"
                >
                  <Send className="h-4 w-4 ml-0.5" />
                </button>
              </div>
              )}
            </form>

            {/* Mobil: Eingedocktes Emoji-/GIF-Panel UNTER dem Eingabefeld (tauscht Platz mit der Tastatur wie bei Discord!) */}
            {isMobileViewport && !myModeration.isMuted && pickerMode === 'emoji' && (
              <EmojiPickerPopover
                variant="docked"
                onSelect={(em) => {
                  if (inputRef.current) {
                    inputRef.current.insertText(em, { focus: false });
                  } else {
                    setDraft((prev) => `${prev}${em}`);
                  }
                }}
                onDeleteBackward={() => inputRef.current?.deleteBackward()}
                onSwitchToGif={() => setPickerMode('gif')}
                onClose={() => setPickerMode('none')}
              />
            )}

            {isMobileViewport && !myModeration.isMuted && pickerMode === 'gif' && (
              <GifPickerPopover
                variant="docked"
                isAdmin={user.role === 'admin'}
                onSelectGif={(url, title) => void handleSendGif(url, title)}
                onSwitchToEmoji={() => setPickerMode('emoji')}
                onClose={() => setPickerMode('none')}
              />
            )}
          </>
        )}
      </section>

      {/* HANDY DISCORD-AKTIONSMENUE (Bottom-Sheet beim Antippen einer Nachricht) */}
      {mobileActionMsg && (
        <div
          data-no-page-swipe="true"
          className="md:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex flex-col justify-end"
        >
          <div className="flex-1" onClick={() => setMobileActionMsg(null)} />
          <div className="rounded-t-3xl bg-[#EDEDED] dark:bg-[#23262C] border-t-2 border-[#B0B0B0] dark:border-[#444A54] p-4 space-y-3 pb-safe shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#CCCCCC] dark:border-[#363B44]">
              <div className="min-w-0">
                <div className="text-xs font-extrabold truncate">
                  {mobileActionMsg.senderDisplayName}
                </div>
                <div className="text-[11px] opacity-70 truncate">
                  {mobileActionMsg.content ||
                    (mobileActionMsg.gifUrl ? '🎞️ GIF' : mobileActionMsg.attachedNodeName || 'Nachricht')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileActionMsg(null)}
                className="p-1.5 rounded-xl bg-black/10 dark:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 6 grosse Schnell-Reaktions-Emojis + Mehr */}
            <div className="flex items-center justify-between gap-1">
              {QUICK_REACTIONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => void handleToggleReaction(mobileActionMsg._id, em)}
                  className="h-11 flex-1 rounded-xl bg-white dark:bg-[#2E323B] flex items-center justify-center active:scale-90 transition shadow-sm"
                >
                  <DiscordEmoji emoji={em} className="h-6 w-6" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const id = mobileActionMsg._id;
                  setMobileActionMsg(null);
                  setReactPickerMsgId(id);
                }}
                className="h-11 w-11 rounded-xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center shrink-0"
                title="Mehr Emojis"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>

            {/* Aktionen */}
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setReplyTarget(mobileActionMsg);
                  setMobileActionMsg(null);
                  inputRef.current?.focus();
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-[#2E323B] py-3 px-3 min-h-[44px]"
              >
                <Reply className="h-4 w-4 text-[#1473e6]" /> Antworten
              </button>

              <button
                type="button"
                onClick={() => void handleTogglePin(mobileActionMsg._id)}
                className="flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-[#2E323B] py-3 px-3 min-h-[44px]"
              >
                {mobileActionMsg.pinned ? (
                  <>
                    <PinOff className="h-4 w-4 text-amber-500" /> Pin lösen
                  </>
                ) : (
                  <>
                    <Pin className="h-4 w-4 text-amber-500" /> Anpinnen
                  </>
                )}
              </button>

              {mobileActionMsg.content && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(mobileActionMsg.content);
                    setMobileActionMsg(null);
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-[#2E323B] py-3 px-3 min-h-[44px]"
                >
                  <Copy className="h-4 w-4 text-emerald-500" /> Text kopieren
                </button>
              )}

              {mobileActionMsg.senderId === user._id && !myModeration.isMuted && (
                <button
                  type="button"
                  onClick={() => startEditMessage(mobileActionMsg)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] py-3 px-3 min-h-[44px]"
                >
                  <Pencil className="h-4 w-4" /> Bearbeiten
                </button>
              )}

              {(mobileActionMsg.senderId === user._id || canModerateChat) && (
                <button
                  type="button"
                  onClick={() => void handleDeleteMessage(mobileActionMsg._id)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 py-3 px-3 min-h-[44px]"
                >
                  <Trash2 className="h-4 w-4" /> Löschen
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {profileCard && (
        <ChatUserProfileModal
          userId={profileCard.userId}
          seed={profileCard.seed}
          currentUserId={user._id}
          onStartPrivateChat={startPrivateChatById}
          onCreateGroupWithUser={(targetId) => {
            setPreselectedGroupMemberIds([targetId]);
            setNewModalMode('group');
          }}
          onMentionUser={(handle) => {
            setDraft((prev) => `${prev ? `${prev.trimEnd()} ` : ''}@${handle} `);
            inputRef.current?.focus();
          }}
          onOpenSharedGroup={(channelId) => {
            setActiveChannelId(channelId);
            setDrawerOpen(false);
          }}
          onModerationChanged={() => void loadChannels(false)}
          onClose={() => setProfileCard(null)}
        />
      )}

      {channelSettingsOpen && activeChannel && !activeChannel.isDirect && !isActiveGroup && (canCreateChannels || canClearChannels || canDeleteGlobalChannels) && (
        <ChannelSettingsModal
          channel={activeChannel}
          categories={categories}
          currentUser={user}
          canManageGlobalChannels={canCreateChannels}
          canClearChannels={canClearChannels}
          canDeleteGlobalChannels={canDeleteGlobalChannels}
          onUpdated={async () => {
            await loadChannels(false);
          }}
          onCleared={async () => {
            if (activeChannelId) await loadMessages(activeChannelId, false);
            await loadChannels(false);
          }}
          onDeleted={async () => {
            setChannelSettingsOpen(false);
            setActiveChannelId(null);
            setMessages([]);
            setPinnedMessages([]);
            await loadChannels(true);
          }}
          onClose={() => setChannelSettingsOpen(false)}
        />
      )}

      {groupSettingsOpen && activeChannel && isActiveGroup && (
        <GroupSettingsModal
          channel={activeChannel}
          currentUser={user}
          allUsers={directoryUsers}
          onOpenUserProfile={(m) =>
            openUserProfile(m._id, {
              _id: m._id,
              username: m.username,
              displayName: m.displayName,
              avatarUrl: m.avatarUrl,
              status: m.status,
              lastSeenAt: m.lastSeenAt,
              isLoggedIn: m.isLoggedIn,
            })
          }
          onUpdated={async () => {
            await loadChannels(false);
            if (activeChannelId) await loadMessages(activeChannelId, true);
          }}
          onLeftOrDeleted={async () => {
            setGroupSettingsOpen(false);
            setActiveChannelId(null);
            setMessages([]);
            setPinnedMessages([]);
            await loadChannels(true);
          }}
          onClose={() => setGroupSettingsOpen(false)}
        />
      )}

      {categoryManagerOpen && canCreateChannels && (
        <ChatCategoryManagerModal
          categories={categories}
          publicChannels={channels.filter((c) => !c.isDirect && !c.isGroup && c.isPublic)}
          onChanged={async () => {
            await loadChannels(false);
          }}
          onClose={() => setCategoryManagerOpen(false)}
        />
      )}

      {newModalMode && (
        <NewChannelModal
          initialMode={newModalMode}
          initialSelectedMemberIds={preselectedGroupMemberIds}
          initialCategoryId={newModalCategoryId}
          categories={categories}
          canCreateChannels={canCreateChannels}
          canCreatePrivateGroups={canCreatePrivateGroups}
          users={directoryUsers}
          onCreated={async (channelId) => {
            setNewModalMode(null);
            setNewModalCategoryId(null);
            setPreselectedGroupMemberIds([]);
            await loadChannels(false);
            setActiveChannelId(channelId);
          }}
          onClose={() => {
            setNewModalMode(null);
            setNewModalCategoryId(null);
            setPreselectedGroupMemberIds([]);
          }}
        />
      )}

      {attachOpen && (
        <AttachFileModal
          onSelect={(file, autoShare) => {
            setAttachedFile({ file, autoShare });
            setAttachOpen(false);
            inputRef.current?.focus();
          }}
          onClose={() => setAttachOpen(false)}
        />
      )}

      {previewNode && (
        <FilePreviewModal
          node={previewNode}
          canDownload={true}
          onClose={() => setPreviewNode(null)}
        />
      )}
    </div>
  );
}
