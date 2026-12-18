'use client';

export const PUSH_STATUS_EVENT = 'hr-push-status-changed';

export function isPushSupportedInBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'Notification' in window &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushSubscribeResult {
  ok: boolean;
  subscribedCount?: number;
  error?: string;
}

export async function subscribeDeviceToWebPush(sendTest = false): Promise<PushSubscribeResult> {
  if (!isPushSupportedInBrowser()) {
    return {
      ok: false,
      error:
        'Web Push wird in diesem Browser nicht unterstützt (erfordert HTTPS bzw. auf dem iPhone die installierte App).',
    };
  }

  try {
    const reg =
      (await navigator.serviceWorker.getRegistration('/')) ||
      (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
    await navigator.serviceWorker.ready;

    const cfgRes = await fetch('/api/push/subscribe', { cache: 'no-store' });
    const cfgJson = await cfgRes.json().catch(() => ({}));
    if (!cfgRes.ok) {
      if (cfgRes.status === 404) {
        return {
          ok: false,
          error:
            'Push-API nicht gefunden (HTTP 404) – bitte Cloud einmal stoppen, neu bauen und neu starten.',
        };
      }
      return {
        ok: false,
        error:
          cfgJson.error ||
          `Push-Schlüssel konnte nicht vom Server geladen werden (HTTP ${cfgRes.status}).`,
      };
    }

    const publicKey: string = cfgJson.publicKey || '';
    if (!publicKey) {
      return { ok: false, error: 'Kein VAPID-Schlüssel vom Server erhalten.' };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = sub.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return { ok: false, error: 'Unvollständiges Push-Abo vom Browser erhalten.' };
    }

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys.p256dh,
          auth: subJson.keys.auth,
        },
        sendTest,
      }),
    });
    const saveJson = await saveRes.json().catch(() => ({}));
    if (!saveRes.ok) {
      return {
        ok: false,
        error:
          saveJson.error ||
          `Push-Abo konnte nicht gespeichert werden (HTTP ${saveRes.status}).`,
      };
    }

    window.dispatchEvent(new Event(PUSH_STATUS_EVENT));

    if (sendTest && saveJson.testResult && !saveJson.testResult.ok) {
      return {
        ok: false,
        subscribedCount: Number(saveJson.subscribedCount || 1),
        error: saveJson.testResult.error || 'Test-Push konnte nicht zugestellt werden.',
      };
    }

    return {
      ok: true,
      subscribedCount: Number(saveJson.subscribedCount || 1),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Push-Registrierung fehlgeschlagen.';
    return { ok: false, error: msg };
  }
}

export async function unsubscribeDeviceFromWebPush(): Promise<{
  ok: boolean;
  subscribedCount: number;
}> {
  let count = 0;
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        const res = await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint }),
        });
        const json = await res.json().catch(() => ({}));
        count = Number(json.subscribedCount || 0);
      }
    }
    window.dispatchEvent(new Event(PUSH_STATUS_EVENT));
    return { ok: true, subscribedCount: count };
  } catch {
    return { ok: false, subscribedCount: count };
  }
}
