'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  MessageSquare,
  Calendar as CalIcon,
  AlertTriangle,
  Sparkles,
  Smartphone,
  X,
  Trash2,
  Volume2,
  VolumeX,
  Send,
  Terminal,
} from 'lucide-react';
import { ModuleId, NotificationSoundPreset, UserNotificationRecord } from '@/types';
import { playNotificationSound, playTestSound } from '@/lib/sound';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';
import {
  isPushSupportedInBrowser,
  PUSH_STATUS_EVENT,
  subscribeDeviceToWebPush,
  unsubscribeDeviceFromWebPush,
} from '@/lib/push-client';

interface UnreadChatChannelItem {
  channelId: string;
  channelName: string;
  isDirect: boolean;
  unreadCount: number;
  lastSenderName: string;
  lastMessagePreview: string;
  lastMessageAt: string;
}

function formatShortTimeDe(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (diffMin < 1) return 'gerade eben';
  if (diffMin < 60) return `vor ${diffMin} Min.`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `vor ${diffH} Std.`;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

export function NotificationBell({
  userId,
  soundEnabled = true,
  soundPreset = 'chime',
  soundVolume = 0.65,
  isDnd = false,
  onToggleSound,
  onNavigate,
}: {
  userId: string;
  soundEnabled?: boolean;
  soundPreset?: NotificationSoundPreset;
  soundVolume?: number;
  isDnd?: boolean;
  onToggleSound?: () => void;
  onNavigate: (target: {
    module: ModuleId;
    eventId?: string | null;
    channelId?: string | null;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationRecord[]>([]);
  const [unreadChatChannels, setUnreadChatChannels] = useState<UnreadChatChannelItem[]>([]);
  const [totalBadgeCount, setTotalBadgeCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadChatTotal, setUnreadChatTotal] = useState(0);

  const [permState, setPermState] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushDeviceCount, setPushDeviceCount] = useState(0);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const seenChatStampRef = useRef<Record<string, string>>({});
  const initializedRef = useRef<boolean>(false);
  const pushSubscribedRef = useRef<boolean>(false);
  pushSubscribedRef.current = pushSubscribed;
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const ensureWebPushSubscription = useCallback(
    async (sendTest = false): Promise<{ ok: boolean; error?: string }> => {
      const res = await subscribeDeviceToWebPush(sendTest);
      if (res.ok) {
        setPushSubscribed(true);
        if (typeof res.subscribedCount === 'number') {
          setPushDeviceCount(res.subscribedCount);
        }
      }
      return res;
    },
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hasNotif = 'Notification' in window;
    const hasPush = isPushSupportedInBrowser();

    setPushSupported(hasPush);
    if (!hasNotif) {
      setPermState('unsupported');
      return;
    }

    const syncPushState = async () => {
      setPermState(Notification.permission);
      if (!hasPush) return;
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        setPushSubscribed(Boolean(sub && Notification.permission === 'granted'));
      } catch {
        setPushSubscribed(false);
      }
      fetch('/api/push/subscribe', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j) setPushDeviceCount(Number(j.subscribedCount || 0));
        })
        .catch(() => {});
    };

    if (hasPush && Notification.permission === 'granted') {
      void ensureWebPushSubscription(false);
    } else {
      void syncPushState();
    }

    const onStatusChanged = () => void syncPushState();
    window.addEventListener(PUSH_STATUS_EVENT, onStatusChanged);
    return () => window.removeEventListener(PUSH_STATUS_EVENT, onStatusChanged);
  }, [userId, ensureWebPushSubscription]);

  const showDeviceNotification = useCallback(
    async (
      title: string,
      body: string,
      data: { targetModule?: ModuleId | null; targetEventId?: string | null; targetChannelId?: string | null },
      tag: string
    ) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      // Wenn echtes Web Push aktiv ist, uebernimmt der Service Worker Hintergrund-Banner (keine Duplikate!)
      if (pushSubscribedRef.current) return;

      try {
        if ('serviceWorker' in navigator && window.isSecureContext) {
          const reg = await navigator.serviceWorker.ready;
          if (reg && 'showNotification' in reg) {
            await reg.showNotification(title, {
              body,
              icon: '/icon-192.png',
              badge: '/icon-192.png',
              tag,
              data,
            });
            return;
          }
        }
        const n = new Notification(title, {
          body,
          icon: '/icon-192.png',
          tag,
        });
        n.onclick = () => {
          window.focus();
          if (data.targetModule) {
            onNavigateRef.current({
              module: data.targetModule,
              eventId: data.targetEventId,
              channelId: data.targetChannelId,
            });
          }
          n.close();
        };
      } catch {
        // Browser-Beschraenkung ignorieren
      }
    },
    []
  );

  const updateAppBadge = useCallback((count: number) => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    try {
      if (count > 0 && typeof nav.setAppBadge === 'function') {
        void nav.setAppBadge(count);
      } else if (count === 0 && typeof nav.clearAppBadge === 'function') {
        void nav.clearAppBadge();
      }
    } catch {
      // nicht unterstuetzt
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const nextNotifs: UserNotificationRecord[] = json.notifications || [];
      const nextChat: UnreadChatChannelItem[] = json.unreadChatChannels || [];
      const nextTotal = Number(json.totalBadgeCount || 0);

      setNotifications(nextNotifs);
      setUnreadChatChannels(nextChat);
      setUnreadNotifCount(Number(json.unreadNotificationCount || 0));
      setUnreadChatTotal(Number(json.unreadChatTotal || 0));
      setTotalBadgeCount(nextTotal);
      updateAppBadge(nextTotal);

      if (!initializedRef.current) {
        nextNotifs.forEach((n) => seenNotifIdsRef.current.add(n._id));
        nextChat.forEach((c) => {
          seenChatStampRef.current[c.channelId] = c.lastMessageAt;
        });
        initializedRef.current = true;
        return;
      }

      let soundToPlay: 'urgent' | 'notification' | 'chat' | null = null;

      for (const n of nextNotifs) {
        if (!n.read && !seenNotifIdsRef.current.has(n._id)) {
          seenNotifIdsRef.current.add(n._id);
          if (n.type === 'shift_absence' || n.type === 'absence_request' || n.type === 'chat_moderation' || (n.type === 'deploy_status' && /FEHLGESCHLAGEN|ROLLBACK|FEHLER/i.test(n.title))) {
            soundToPlay = 'urgent';
          } else if (soundToPlay !== 'urgent') {
            soundToPlay = 'notification';
          }
          void showDeviceNotification(
            n.title,
            n.body,
            {
              targetModule: n.targetModule || 'shifts',
              targetEventId: n.targetEventId || null,
              targetChannelId: n.targetChannelId || null,
            },
            `hr-notif-${n._id}`
          );
        }
      }

      for (const ch of nextChat) {
        const prevStamp = seenChatStampRef.current[ch.channelId];
        if (!prevStamp || ch.lastMessageAt > prevStamp) {
          seenChatStampRef.current[ch.channelId] = ch.lastMessageAt;
          if (!soundToPlay) soundToPlay = 'chat';
          void showDeviceNotification(
            ch.isDirect ? `Chat von ${ch.lastSenderName}` : `${ch.channelName} • ${ch.lastSenderName}`,
            ch.lastMessagePreview,
            { targetModule: 'chat', targetChannelId: ch.channelId },
            `hr-chat-${ch.channelId}`
          );
        }
      }

      if (soundToPlay) {
        playNotificationSound(soundToPlay);
      }
    } catch {
      // ignorieren
    }
  }, [showDeviceNotification, updateAppBadge]);

  useEffect(() => {
    initializedRef.current = false;
    seenNotifIdsRef.current = new Set();
    seenChatStampRef.current = {};
    void loadNotifications();

    const unsubRealtime = subscribeRealtimeTopics(
      ['notifications', 'chat', 'shifts', 'absences'],
      () => void loadNotifications(),
      150
    );

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadNotifications();
      }
    }, 45_000);

    const onRefreshEvent = () => void loadNotifications();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadNotifications();
    };
    const onSwMessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (msg && msg.type === 'HR_NOTIFICATION_CLICK' && msg.targetModule) {
        onNavigateRef.current({
          module: msg.targetModule as ModuleId,
          eventId: msg.targetEventId || null,
          channelId: msg.targetChannelId || null,
        });
      }
    };

    window.addEventListener('hr-notifications-changed', onRefreshEvent);
    document.addEventListener('visibilitychange', onVisibility);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      unsubRealtime();
      clearInterval(timer);
      window.removeEventListener('hr-notifications-changed', onRefreshEvent);
      document.removeEventListener('visibilitychange', onVisibility);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [userId, loadNotifications]);

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    setPushBusy(true);
    setPushFeedback(null);
    try {
      const result = await Notification.requestPermission();
      setPermState(result);
      if (result !== 'granted') {
        setPushFeedback({
          type: 'err',
          text: 'Berechtigung wurde nicht erteilt.',
        });
        return;
      }

      if (pushSupported) {
        const res = await ensureWebPushSubscription(true);
        if (res.ok) {
          setPushFeedback({
            type: 'ok',
            text: 'Hintergrund-Push ist aktiv! Test-Benachrichtigung wurde gesendet.',
          });
        } else {
          setPushFeedback({
            type: 'err',
            text: res.error || 'Hintergrund-Push konnte nicht eingerichtet werden.',
          });
        }
      } else {
        await showDeviceNotification(
          'Benachrichtigungen aktiv',
          'Du erhältst ab sofort Mitteilungen bei Event-Einteilungen und neuen Chat-Nachrichten.',
          { targetModule: 'shifts' },
          'hr-notif-welcome-test'
        );
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      const res = await ensureWebPushSubscription(true);
      if (res.ok) {
        setPushFeedback({
          type: 'ok',
          text: 'Test-Push wurde über den Push-Server an dieses Gerät gesendet!',
        });
      } else {
        setPushFeedback({
          type: 'err',
          text: res.error || 'Test-Push fehlgeschlagen.',
        });
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePushOnThisDevice = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      const res = await unsubscribeDeviceFromWebPush();
      setPushDeviceCount(res.subscribedCount);
      setPushSubscribed(false);
      setPushFeedback({
        type: 'ok',
        text: 'Hintergrund-Push für dieses Gerät deaktiviert.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleOpenNotification = async (n: UserNotificationRecord) => {
    if (!n.read) {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_one', notificationId: n._id }),
      }).catch(() => {});
      void loadNotifications();
    }
    setOpen(false);
    if (n.targetModule) {
      onNavigate({
        module: n.targetModule,
        eventId: n.targetEventId || null,
        channelId: n.targetChannelId || null,
      });
    }
  };

  const handleOpenChatChannel = async (ch: UnreadChatChannelItem) => {
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_chat_channel', channelId: ch.channelId }),
    }).catch(() => {});
    setOpen(false);
    onNavigate({ module: 'chat', channelId: ch.channelId });
    void loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_all' }),
    }).catch(() => {});
    void loadNotifications();
  };

  const handleClearRead = async () => {
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'clear_read' }),
    }).catch(() => {});
    void loadNotifications();
  };

  const renderNotifIcon = (type: UserNotificationRecord['type']) => {
    if (type === 'shift_absence') return <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />;
    if (type === 'absence_request') return <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0" />;
    if (type === 'absence_rejected' || type === 'chat_moderation') return <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />;
    if (type === 'shift_assigned' || type === 'event_published' || type === 'absence_approved') {
      return <CalIcon className="h-4 w-4 text-emerald-500 shrink-0" />;
    }
    if (type === 'chat_message') return <MessageSquare className="h-4 w-4 text-[#1473e6] shrink-0" />;
    if (type === 'deploy_status') return <Terminal className="h-4 w-4 text-sky-500 shrink-0" />;
    return <Sparkles className="h-4 w-4 text-violet-500 shrink-0" />;
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setPushFeedback(null);
          void loadNotifications();
        }}
        className="relative p-2 rounded-lg text-[#2E2E2E] dark:text-[#E5E5E5] hover:bg-[#B8B8B8] dark:hover:bg-[#333333] transition"
        aria-label={`Benachrichtigungen (${totalBadgeCount} ungelesen)`}
        title={
          totalBadgeCount > 0
            ? `${totalBadgeCount} neue Benachrichtigung(en)`
            : 'Benachrichtigungen'
        }
      >
        {totalBadgeCount > 0 ? (
          <BellRing className="h-4.5 w-4.5 text-[#1473e6] dark:text-[#60A5FA]" />
        ) : (
          <Bell className="h-4.5 w-4.5" />
        )}
        {totalBadgeCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow ring-2 ring-[#C8C8C8] dark:ring-[#1C1E22]">
            {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed sm:absolute left-2 right-2 sm:left-auto sm:right-0 top-14 sm:top-auto sm:mt-1.5 sm:w-[420px] max-w-[calc(100vw-1rem)] max-h-[82vh] rounded-2xl bg-[#EDEDED] dark:bg-[#2A2D34] text-[#222222] dark:text-[#EAEAEA] shadow-2xl border border-[#A8A8A8] dark:border-[#4A4E57] z-50 flex flex-col overflow-hidden">
            {/* Kopfzeile (feste einzeilige Geometrie — verzieht sich bei neuen Meldungen nicht) */}
            <div className="px-4 py-3 bg-[#DFDFDF] dark:bg-[#21242A] border-b border-[#CCCCCC] dark:border-[#40444C] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="h-4 w-4 text-[#1473e6] shrink-0" />
                <span className="font-extrabold text-sm truncate">Benachrichtigungen</span>
                {totalBadgeCount > 0 && (
                  <span className="inline-flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5 leading-none whitespace-nowrap shrink-0">
                    {totalBadgeCount > 99 ? '99+' : totalBadgeCount} neu
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onToggleSound && (
                  <button
                    type="button"
                    onClick={() => {
                      const turningOn = !soundEnabled || soundPreset === 'mute';
                      onToggleSound();
                      if (turningOn) {
                        playTestSound(soundPreset === 'mute' ? 'chime' : soundPreset, soundVolume, 'notification');
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                      soundEnabled && soundPreset !== 'mute' && !isDnd
                        ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                        : 'text-[#666] dark:text-[#9CA3AF] hover:bg-black/10 dark:hover:bg-white/10'
                    }`}
                    title={
                      isDnd
                        ? 'Stumm (Status: Nicht stören)'
                        : soundEnabled && soundPreset !== 'mute'
                        ? 'Benachrichtigungstöne sind AN (klicken zum Stummschalten)'
                        : 'Benachrichtigungstöne sind AUS (klicken zum Einschalten)'
                    }
                  >
                    {soundEnabled && soundPreset !== 'mute' && !isDnd ? (
                      <Volume2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="hidden sm:inline whitespace-nowrap">
                      {isDnd ? 'Stumm' : soundEnabled && soundPreset !== 'mute' ? 'Ton AN' : 'Ton AUS'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
                  aria-label="Benachrichtigungen schließen"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Hintergrund-Push Status & Steuerung (auch wenn App geschlossen ist!) */}
            <div className="px-3.5 py-2.5 bg-sky-500/10 border-b border-sky-500/25 space-y-1.5 shrink-0">
              {permState === 'granted' && pushSubscribed ? (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0 font-bold text-emerald-800 dark:text-emerald-300">
                    <Smartphone className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Hintergrund-Push aktiv ({pushDeviceCount || 1}{' '}
                      {(pushDeviceCount || 1) === 1 ? 'Gerät' : 'Geräte'})
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleSendTestPush()}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-2 py-1 text-[10px] font-bold whitespace-nowrap shrink-0"
                      title="Echte Push-Testnachricht an dieses Gerät senden"
                    >
                      <Send className="h-3 w-3" />
                      <span>{pushBusy ? '...' : 'Test'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleDisablePushOnThisDevice()}
                      className="rounded-lg border border-[#B0B0B0] dark:border-[#525660] px-2 py-1 text-[10px] font-bold hover:bg-black/10 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
                      title="Hintergrund-Push auf diesem Gerät ausschalten"
                    >
                      Aus
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-[11px] min-w-0">
                    <Smartphone className="h-4 w-4 text-[#1473e6] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      {permState === 'denied' ? (
                        <span className="text-amber-800 dark:text-amber-300 font-semibold">
                          Benachrichtigungen im Browser blockiert – bitte in den Website-Einstellungen erlauben.
                        </span>
                      ) : permState === 'unsupported' ? (
                        <span className="text-[#555] dark:text-[#BBB]">
                          Für Push bei geschlossener App auf iPhone bitte zuerst über „Teilen → Zum Home-Bildschirm“ installieren.
                        </span>
                      ) : (
                        <span className="font-semibold text-[#1E1E1E] dark:text-[#EAEAEA]">
                          Push auch bei geschlossener App aktivieren (Chat &amp; Einteilungen)
                        </span>
                      )}
                    </div>
                  </div>
                  {(permState === 'default' || (permState === 'granted' && !pushSubscribed)) && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleEnablePush()}
                      className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-50 text-white px-2.5 py-1.5 text-[11px] font-bold shrink-0"
                    >
                      {pushBusy ? '...' : permState === 'granted' ? 'Aktivieren' : 'Erlauben'}
                    </button>
                  )}
                </div>
              )}

              {pushFeedback && (
                <div
                  className={`text-[10.5px] font-bold ${
                    pushFeedback.type === 'ok'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {pushFeedback.text}
                </div>
              )}
            </div>

            {/* Aktionsleiste: Alle gelesen / Gelesene leeren (eigene Zeile, kein Verziehen!) */}
            {(totalBadgeCount > 0 || notifications.some((n) => n.read)) && (
              <div className="px-3.5 py-2 bg-[#E5E6E9] dark:bg-[#23262D] border-b border-[#CCCCCC] dark:border-[#3D414A] flex items-center justify-between gap-2 shrink-0">
                {totalBadgeCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6]/12 hover:bg-[#1473e6]/22 text-[#1473e6] dark:text-[#60A5FA] px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 transition"
                    title="Alle Benachrichtigungen und Chat-Hinweise als gelesen markieren"
                  >
                    <CheckCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Alle als gelesen markieren</span>
                  </button>
                ) : (
                  <span />
                )}
                {notifications.some((n) => n.read) && (
                  <button
                    type="button"
                    onClick={() => void handleClearRead()}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#666] dark:text-[#A3ACB8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap shrink-0 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Gelesene leeren</span>
                  </button>
                )}
              </div>
            )}

            {/* Inhalt */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#D6D6D6] dark:divide-[#3A3E46]">
              {/* 1. UNGELESENE CHAT-NACHRICHTEN */}
              {unreadChatChannels.length > 0 && (
                <div className="p-2.5 space-y-1.5">
                  <div className="px-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1473e6] flex items-center justify-between">
                    <span>Ungelesene Chat-Nachrichten ({unreadChatTotal})</span>
                  </div>
                  {unreadChatChannels.map((ch) => (
                    <button
                      key={ch.channelId}
                      type="button"
                      onClick={() => void handleOpenChatChannel(ch)}
                      className="w-full text-left rounded-xl bg-white dark:bg-[#202329] hover:bg-[#1473e6]/10 border border-[#D4D4D4] dark:border-[#3D414A] p-2.5 transition flex items-start gap-2.5"
                    >
                      <div className="h-8 w-8 rounded-lg bg-[#1473e6]/15 text-[#1473e6] flex items-center justify-center shrink-0">
                        <MessageSquare className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold truncate">{ch.channelName}</span>
                          <span className="rounded-full bg-[#1473e6] text-white text-[10px] font-extrabold px-1.5 py-0.5 shrink-0">
                            {ch.unreadCount}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#555] dark:text-[#BDBDBD] truncate mt-0.5">
                          <strong>{ch.lastSenderName}:</strong> {ch.lastMessagePreview}
                        </div>
                        <div className="text-[10px] text-[#888] mt-0.5">
                          {formatShortTimeDe(ch.lastMessageAt)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* 2. EINTEILUNGEN & SYSTEM-BENACHRICHTIGUNGEN */}
              <div className="p-2.5 space-y-1.5">
                <div className="px-1.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#666] dark:text-[#9E9E9E] truncate">
                    Mitteilungen &amp; Einteilungen ({unreadNotifCount} ungelesen)
                  </span>
                </div>

                {notifications.length === 0 && unreadChatChannels.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#666] dark:text-[#9E9E9E]">
                    Alles auf dem neuesten Stand – keine offenen Benachrichtigungen.
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="py-3 text-center text-[11px] text-[#777] dark:text-[#9E9E9E]">
                    Keine weiteren Mitteilungen.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n._id}
                      type="button"
                      onClick={() => void handleOpenNotification(n)}
                      className={`w-full text-left rounded-xl border p-2.5 transition flex items-start gap-2.5 ${
                        n.read
                          ? 'bg-transparent border-transparent hover:bg-black/5 dark:hover:bg-white/5 opacity-75'
                          : 'bg-white dark:bg-[#202329] border-[#1473e6]/45 shadow-sm hover:border-[#1473e6]'
                      }`}
                    >
                      <div className="mt-0.5">{renderNotifIcon(n.type)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-extrabold leading-snug break-words min-w-0">
                            {n.title}
                          </span>
                          {!n.read && (
                            <span className="h-2 w-2 rounded-full bg-[#1473e6] shrink-0 mt-1" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#555] dark:text-[#C4C4C4] mt-0.5 leading-snug break-words">
                          {n.body}
                        </p>
                        <div className="text-[10px] text-[#888] mt-1">
                          {formatShortTimeDe(n.createdAt)}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
