import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUuid, timeoutSignal } from '../src/lib/browser-compat.ts';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test('randomUuid produces valid v4 UUIDs even without crypto.randomUUID', () => {
  assert.match(randomUuid(), UUID_V4);
  const original = globalThis.crypto;
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues: (arr) => original.getRandomValues(arr) },
  });
  try {
    const fallback = randomUuid();
    assert.match(fallback, UUID_V4);
    assert.notEqual(fallback, randomUuid());
  } finally {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: original });
  }
});

test('timeoutSignal combines timeout and parent abort without AbortSignal.any or AbortSignal.timeout', async () => {
  const originalAny = AbortSignal.any;
  const originalTimeout = AbortSignal.timeout;
  Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
  Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: undefined });
  try {
    const parent = new AbortController();
    const combined = timeoutSignal(5000, parent.signal);
    assert.equal(combined.aborted, false);
    parent.abort('user_cancelled');
    assert.equal(combined.aborted, true);
    assert.equal(combined.reason, 'user_cancelled');

    const timedOut = timeoutSignal(20);
    assert.equal(timedOut.aborted, false);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(timedOut.aborted, true);
  } finally {
    Object.defineProperty(AbortSignal, 'any', { configurable: true, value: originalAny });
    Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: originalTimeout });
  }
});
