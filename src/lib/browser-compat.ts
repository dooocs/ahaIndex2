const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

/** RFC 4122 v4 UUID that works on older browsers / WebViews without crypto.randomUUID. */
export function randomUuid(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return (
    HEX[bytes[0]] + HEX[bytes[1]] + HEX[bytes[2]] + HEX[bytes[3]] + '-' +
    HEX[bytes[4]] + HEX[bytes[5]] + '-' +
    HEX[bytes[6]] + HEX[bytes[7]] + '-' +
    HEX[bytes[8]] + HEX[bytes[9]] + '-' +
    HEX[bytes[10]] + HEX[bytes[11]] + HEX[bytes[12]] + HEX[bytes[13]] + HEX[bytes[14]] + HEX[bytes[15]]
  );
}

/**
 * Combines multiple AbortSignals into one that aborts as soon as any input aborts.
 * Falls back cleanly when AbortSignal.any is unavailable (e.g. Safari < 17.4).
 */
export function anySignal(signals: readonly AbortSignal[]): AbortSignal {
  const AS = globalThis.AbortSignal as (typeof AbortSignal & {
    any?: (signals: AbortSignal[]) => AbortSignal;
  }) | undefined;
  if (typeof AS?.any === 'function') return AS.any([...signals]);
  const controller = new AbortController();
  const already = signals.find((s) => s.aborted);
  if (already) {
    controller.abort(already.reason);
    return controller.signal;
  }
  const listeners: Array<[AbortSignal, () => void]> = [];
  const cleanup = () => {
    for (const [sig, fn] of listeners) sig.removeEventListener('abort', fn);
    listeners.length = 0;
  };
  for (const sig of signals) {
    const onAbort = () => {
      cleanup();
      controller.abort(sig.reason);
    };
    listeners.push([sig, onAbort]);
    sig.addEventListener('abort', onAbort, { once: true });
  }
  return controller.signal;
}

/**
 * Timeout signal optionally combined with a parent AbortSignal.
 * Falls back cleanly when AbortSignal.timeout / AbortSignal.any are unavailable (e.g. Safari < 17.4).
 */
export function timeoutSignal(ms: number, parent?: AbortSignal): AbortSignal {
  const AS = globalThis.AbortSignal as (typeof AbortSignal & {
    timeout?: (ms: number) => AbortSignal;
    any?: (signals: AbortSignal[]) => AbortSignal;
  }) | undefined;
  if (typeof AS?.timeout === 'function') {
    const timer = AS.timeout(ms);
    if (!parent) return timer;
    if (typeof AS.any === 'function') return AS.any([parent, timer]);
  }
  const controller = new AbortController();
  const onParentAbort = () => {
    clearTimeout(id);
    controller.abort(parent?.reason);
  };
  if (parent?.aborted) {
    controller.abort(parent.reason);
    return controller.signal;
  }
  const id = setTimeout(() => {
    parent?.removeEventListener('abort', onParentAbort);
    controller.abort(new DOMException('The operation timed out.', 'TimeoutError'));
  }, ms);
  parent?.addEventListener('abort', onParentAbort, { once: true });
  return controller.signal;
}
