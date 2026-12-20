import { createClient } from '@supabase/supabase-js';
import { timeoutSignal } from './browser-compat.ts';
import { community } from './community-config';
import { communityStorageKey } from './community-model';
import { communityFunctionFetch } from './community-transport';

export const communityClient = community ? createClient(community.url, community.key, {
  auth: {
    storageKey: communityStorageKey(community.url),
    detectSessionInUrl: typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/auth/callback',
    persistSession: true,
    autoRefreshToken: true,
  },
  global: { fetch: communityFunctionFetch(community,(url, options) => fetch(url, { ...options, signal: options?.signal || timeoutSignal(15000) })) },
}) : null;
