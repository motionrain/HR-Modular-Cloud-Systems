import { EventEmitter } from 'events';
import crypto from 'crypto';
import { ChatMessage } from '@/types';

export type RealtimeTopic =
  | 'chat'
  | 'shifts'
  | 'pony'
  | 'calendar'
  | 'tasks'
  | 'notifications'
  | 'absences'
  | 'approvals'
  | 'workspace';

export interface RealtimeEventPayload {
  id: string;
  topic: RealtimeTopic;
  action?: string;
  actorId?: string | null;
  /** Wenn gesetzt, erhalten nur diese Benutzer-IDs das Event; sonst alle eingeloggten Mitglieder */
  targetUserIds?: string[] | null;
  channelId?: string | null;
  eventId?: string | null;
  shiftId?: string | null;
  /** Optional fertige Chat-Nachricht fuer sofortiges Einhaengen ohne Extra-Request */
  message?: ChatMessage | null;
  ts: number;
}

declare global {
  // eslint-disable-next-line no-var
  var _hrRealtimeBus: EventEmitter | undefined;
}

function getRealtimeBus(): EventEmitter {
  if (!global._hrRealtimeBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    global._hrRealtimeBus = emitter;
  }
  return global._hrRealtimeBus;
}

export function publishRealtimeEvent(
  event: Omit<RealtimeEventPayload, 'id' | 'ts'>
): void {
  try {
    const payload: RealtimeEventPayload = {
      ...event,
      id: crypto.randomUUID(),
      ts: Date.now(),
    };
    getRealtimeBus().emit('event', payload);
  } catch (err) {
    console.error('publishRealtimeEvent error:', err);
  }
}

export function subscribeRealtimeEvents(
  listener: (event: RealtimeEventPayload) => void
): () => void {
  const bus = getRealtimeBus();
  bus.on('event', listener);
  return () => {
    bus.off('event', listener);
  };
}
