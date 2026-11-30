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
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    headers: { 'Content-Type': 'application/json', apikey: blogConfig.key, Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  const result = await request.json();
  if (!request.ok) throw new Error(result?.error || 'service_unavailable');
  return result;
}

export async function uploadBlogMedia(id: string, media: string, file: Blob, signal: AbortSignal) {
  const grant = await blogRequest({ action: 'upload', id, media, size: file.size }, signal, true);
  const upload = new URL(grant.url);
  if (upload.protocol !== 'https:' || upload.port || upload.username || upload.password ||
    !/^[a-z0-9-]+\.oss-cn-[a-z0-9-]+\.aliyuncs\.com$/.test(upload.hostname) || upload.pathname !== '/') {
    throw new Error('media_unavailable');
  }
  const form = new FormData();
  for (const [key, value] of Object.entries<string>(grant.fields)) form.append(key, value);
  form.append('file', file, media);
  const response = await fetch(upload, {
    method: 'POST', body: form, redirect: 'error', credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
  });
  // The same file and object ID are reused after a lost response; the function
  // checks object metadata before it accepts the post's media references.
  if (!response.ok && response.status !== 409) throw new Error('upload_failed');
}
