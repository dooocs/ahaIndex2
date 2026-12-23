import { BLOG_MEDIA_BUCKET } from './blog-content';
import { timeoutSignal } from './browser-compat.ts';
import { community } from './community-config';
import { communityClient } from './community-client';
import { CONSOLIDATED_ORIGIN } from './consolidated-supabase';
import { communityFunctionFetch } from './community-transport';
import { isSiteOwnerCandidate } from './site-admin';

export const blogConfig = community && new URL(community.url).origin === CONSOLIDATED_ORIGIN ? community : null;
export const blogAuth = blogConfig ? communityClient?.auth : null;

export async function blogRequest(body: Record<string, unknown>, signal: AbortSignal, owner = false) {
  if (!blogConfig) throw new Error('service_unavailable');
  let token = blogConfig.key;
  if (owner) {
    const response = await blogAuth?.getSession();
    const session = response?.data.session;
    if (response?.error || !session || !isSiteOwnerCandidate(session.user)) throw new Error('owner_required');
    token = session.access_token;
  }
  const request = await communityFunctionFetch(blogConfig)(blogConfig.url + '/functions/v1/meet-api/blog', {
    method: 'POST', cache: 'no-store',
    signal: timeoutSignal(45000, signal),
    headers: { 'Content-Type': 'application/json', apikey: blogConfig.key, Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  const result = await request.json();
  if (!request.ok) {
    const err = new Error(result?.error || 'service_unavailable') as Error & { details?: Record<string, unknown> };
    if (result && typeof result === 'object') err.details = result;
    throw err;
  }
  return result;
}

export async function uploadBlogMedia(id: string, media: string, file: Blob, signal: AbortSignal) {
  const grant = await blogRequest({ action: 'upload', id, media, size: file.size }, signal, true);
  if (grant.exists === true) return;
  const upload = new URL(grant.url);
  if (!blogConfig || upload.origin !== blogConfig.url || upload.username || upload.password ||
    upload.pathname !== `/storage/v1/object/upload/sign/${BLOG_MEDIA_BUCKET}/${id}/${media}` ||
    !upload.searchParams.get('token')) {
    throw new Error('media_unavailable');
  }
  const form = new FormData();
  form.append('cacheControl', '3600');
  form.append('', file, media);
  const response = await fetch(upload, {
    method: 'PUT', body: form, redirect: 'error', credentials: 'omit',
    headers: { apikey: blogConfig.key, Authorization: 'Bearer ' + blogConfig.key, 'x-upsert': 'false' },
    signal: timeoutSignal(180000, signal),
  });
  // A retry can meet an existing immutable object. Save checks its metadata.
  if (response.ok || response.status === 409) return;
  const error = await response.json().catch(() => null);
  if (String(error?.statusCode) !== '409') throw new Error('upload_failed');
}
