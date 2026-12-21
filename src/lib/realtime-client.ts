'use client';

import { ChatMessage } from '@/types';

export type ClientRealtimeTopic =
  | 'chat'
  | 'shifts'
  | 'pony'
  | 'calendar'
  | 'tasks'
  | 'notifications'
  | 'absences'
  | 'approvals'
  | 'workspace'
  | 'all';

export interface ClientRealtimeEvent {
  id?: string;
  topic: ClientRealtimeTopic;
  action?: string;
  actorId?: string | null;
  channelId?: string | null;
  eventId?: string | null;
  shiftId?: string | null;
  message?: ChatMessage | null;
  isReconnect?: boolean;
  ts: number;
}

export const REALTIME_WINDOW_EVENT = 'hr-realtime-event';
export const REALTIME_BROADCAST_CHANNEL = 'hr_cloud_realtime_v1';

export function emitClientRealtimeEvent(
  ev: ClientRealtimeEvent,
  mirrorToTabs = false
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ClientRealtimeEvent>(REALTIME_WINDOW_EVENT, { detail: ev }));

  if (mirrorToTabs && typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(REALTIME_BROADCAST_CHANNEL);
      bc.postMessage(ev);
      bc.close();
    } catch {
      // BroadcastChannel ggf. nicht verfuegbar
    }
  }
}

export function subscribeRealtimeTopics(
  topics: ClientRealtimeTopic[],
  handler: (ev: ClientRealtimeEvent) => void,
  debounceMs = 150
): () => void {
  if (typeof window === 'undefined') return () => {};
  const topicSet = new Set<ClientRealtimeTopic>(topics);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastEv: ClientRealtimeEvent | null = null;

  const listener = (raw: Event) => {
    const custom = raw as CustomEvent<ClientRealtimeEvent>;
    const detail = custom.detail;
    if (!detail) return;
    if (detail.topic !== 'all' && !topicSet.has(detail.topic)) return;

    if (debounceMs <= 0) {
      handler(detail);
      return;
    }

    lastEv = detail;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (lastEv) {
        const toSend = lastEv;
        lastEv = null;
        handler(toSend);
      }
    }, debounceMs);
  };

  window.addEventListener(REALTIME_WINDOW_EVENT, listener);
  return () => {
    window.removeEventListener(REALTIME_WINDOW_EVENT, listener);
    if (timer) clearTimeout(timer);
  };
}
