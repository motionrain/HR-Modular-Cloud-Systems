export function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = window.atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function extractBase64FromResult(res: unknown): string | null {
  if (!res || typeof res !== 'object') return null;
  const obj = res as Record<string, unknown>;
  if (typeof obj.base64 === 'string' && obj.base64.length > 0) return obj.base64;
  if (obj.result && typeof obj.result === 'object') {
    const inner = obj.result as Record<string, unknown>;
    if (typeof inner.base64 === 'string' && inner.base64.length > 0) return inner.base64;
  }
  return null;
}

export function extractApiError(res: unknown): string | null {
  if (!res || typeof res !== 'object') return null;
  const obj = res as Record<string, unknown>;
  if (obj.ok === false && typeof obj.error === 'string') return obj.error;
  return null;
}
