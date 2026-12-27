import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { anySignal, randomUuid, timeoutSignal } from '../src/lib/browser-compat.ts';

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

test('anySignal combines signals cleanly even when AbortSignal.any is unavailable', () => {
  const originalAny = AbortSignal.any;
  Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
  try {
    const a = new AbortController();
    const b = new AbortController();
    const combined = anySignal([a.signal, b.signal]);
    assert.equal(combined.aborted, false);
    b.abort('owner_changed');
    assert.equal(combined.aborted, true);
    assert.equal(combined.reason, 'owner_changed');

    const preAborted = new AbortController();
    preAborted.abort('already_done');
    const immediate = anySignal([new AbortController().signal, preAborted.signal]);
    assert.equal(immediate.aborted, true);
    assert.equal(immediate.reason, 'already_done');
  } finally {
    Object.defineProperty(AbortSignal, 'any', { configurable: true, value: originalAny });
  }
});

test('client scripts under src/scripts avoid bare crypto.randomUUID and AbortSignal.any', () => {
  const scriptsDir = fileURLToPath(new URL('../src/scripts', import.meta.url));
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (/\.(?:ts|tsx|js|mjs)$/.test(entry.name)) {
        const src = readFileSync(full, 'utf8');
        assert.doesNotMatch(src, /\bcrypto\.randomUUID\s*\(/, `${entry.name} must use randomUuid() from browser-compat`);
        assert.doesNotMatch(src, /\bAbortSignal\.any\s*\(/, `${entry.name} must use anySignal() from browser-compat`);
      }
    }
  };
  visit(scriptsDir);
});
