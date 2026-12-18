import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { RealtimeEventPayload, subscribeRealtimeEvents } from '@/lib/realtime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanupFn: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          doCleanup();
        }
      };

      const doCleanup = () => {
        if (closed) return;
        closed = true;
        if (pingTimer) clearInterval(pingTimer);
        if (unsubscribe) unsubscribe();
        try {
          controller.close();
        } catch {
          // bereits geschlossen
        }
      };

      cleanupFn = doCleanup;

      // Initialer Handshake + Reconnect-Intervall (3s)
      safeEnqueue(`retry: 3000\nevent: connected\ndata: ${JSON.stringify({ ok: true, userId: user._id, ts: Date.now() })}\n\n`);

      const unsubscribe = subscribeRealtimeEvents((ev: RealtimeEventPayload) => {
        if (closed) return;
        if (
          Array.isArray(ev.targetUserIds) &&
          ev.targetUserIds.length > 0 &&
          !ev.targetUserIds.includes(user._id)
        ) {
          return;
        }
        // targetUserIds nicht an den Client leaken
        const { targetUserIds: _omit, ...publicEv } = ev;
        void _omit;
        safeEnqueue(`event: update\ndata: ${JSON.stringify(publicEv)}\n\n`);
      });

      // Keep-Alive alle 25 Sekunden (verhindert Cloudflare-Tunnel 100s Idle-Timeout)
      const pingTimer = setInterval(() => {
        safeEnqueue(`: ping ${Date.now()}\n\n`);
      }, 25_000);

      req.signal.addEventListener('abort', doCleanup, { once: true });
    },
    cancel() {
      cleanupFn?.();
    },
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
