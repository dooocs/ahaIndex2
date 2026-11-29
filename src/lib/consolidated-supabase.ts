import { isCommunityPublicKey } from './community-model.ts';

export const CONSOLIDATED_PROJECT_REF = 'spb-bp1i9c0v2h0d8a82';
export const CONSOLIDATED_ORIGIN = 'https://' + CONSOLIDATED_PROJECT_REF + '.supabase.opentrust.net';

export function trackingSupabase(origin: unknown, publicKey: unknown) {
  if (origin !== CONSOLIDATED_ORIGIN && origin !== CONSOLIDATED_ORIGIN + '/') return null;
  if (typeof publicKey !== 'string') return null;
  const key = publicKey.trim();
  if (!isCommunityPublicKey(key) || key === 'sb_publishable_preview') return null;
  return { origin: CONSOLIDATED_ORIGIN, key };
}
