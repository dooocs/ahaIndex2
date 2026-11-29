import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSOLIDATED_ORIGIN, trackingSupabase } from '../src/lib/consolidated-supabase.ts';
import { personFromRows, SITE_MEDIA } from '../src/lib/people.ts';

const publicKey = 'sb_publishable_test';
const oldCommunity = 'https://spb-x6r06737x2zdpg3x.supabase.opentrust.net';

test('tracking accepts only the consolidated HTTPS origin with a public credential', () => {
  assert.deepEqual(trackingSupabase(CONSOLIDATED_ORIGIN, publicKey), { origin: CONSOLIDATED_ORIGIN, key: publicKey });
  assert.deepEqual(trackingSupabase(CONSOLIDATED_ORIGIN + '/', publicKey), { origin: CONSOLIDATED_ORIGIN, key: publicKey });
  for (const url of [oldCommunity, CONSOLIDATED_ORIGIN + '/other', CONSOLIDATED_ORIGIN + '@elsewhere.test', undefined]) {
    assert.equal(trackingSupabase(url, publicKey), null);
  }
  for (const credential of ['sb_secret_test', 'sb_publishable_preview', undefined]) {
    assert.equal(trackingSupabase(CONSOLIDATED_ORIGIN, credential), null);
  }
  const jwt = (role) => [
    { alg: 'HS256', typ: 'JWT' }, { role },
  ].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.testSignature';
  assert.ok(trackingSupabase(CONSOLIDATED_ORIGIN, jwt('anon')));
  assert.equal(trackingSupabase(CONSOLIDATED_ORIGIN, jwt('service_role')), null);
});

test('portrait parsing accepts the migrated project and preserves OSS images', () => {
  const path = '/storage/v1/object/public/people-portraits/lei-jun/a7ddee9d-507f-49c2-8a92-c973e0d3426f.jpg';
  const person = (avatar_url) => personFromRows({ avatar_url });
  assert.equal(person(CONSOLIDATED_ORIGIN + path).avatar_url, CONSOLIDATED_ORIGIN + path);
  assert.equal(person(oldCommunity + path).avatar_url, undefined);
  assert.equal(person(SITE_MEDIA + 'media/people/avatars/sample.jpg').avatar_url, SITE_MEDIA + 'media/people/avatars/sample.jpg');
  assert.equal(person(CONSOLIDATED_ORIGIN + path + '?token=private').avatar_url, undefined);
});
