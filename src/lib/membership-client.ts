import { timeoutSignal } from './browser-compat.ts';
import { community } from './community-config';
import { communityFunctionFetch } from './community-transport';

export async function memberRequest<T>(action: string, token?: string, params: Record<string, unknown> = {}): Promise<T> {
  if (!community) throw new Error('unavailable_service');
  if (!token && action !== 'catalog') throw new Error('login_required');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: community.key };
  if (token) headers.Authorization = 'Bearer ' + token;
  else if (!community.key.startsWith('sb_publishable_')) headers.Authorization = 'Bearer ' + community.key;
  const response = await communityFunctionFetch(community)(community.url + '/functions/v1/meet-api/membership', {
    method: 'POST', headers, body: JSON.stringify({ ...params, action }),
    cache: 'no-store', redirect: 'error', signal: timeoutSignal(15000),
  });
  const data = await response.json();
  if (!response.ok || !data || data.error) throw new Error(data?.error || 'unavailable_service');
  return data;
}
