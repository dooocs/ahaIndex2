type Env = (name: string) => string | undefined;
type Authorize = (request: Request, env: Env, fetcher: typeof fetch) => Promise<
  { id: string; url: string; key: string } | { error: string; status: number }>;

const ALLOWED_ORIGINS = new Set(['https://www.amazingindex.com', 'https://amazingindex.com']);
const LIST_STATUSES = new Set(['pending', 'published', 'rejected', 'withdrawn']);
const REVIEW_STATUSES = new Set(['published', 'rejected', 'withdrawn']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION_RE = /^[0-9a-f]{32}$/;
const MAX_BODY_BYTES = 8192;
const PHOTO_BUCKET = 'meet-photos';
const PHOTO_TTL_SECONDS = 120;

interface PhotoRow {
  id: string;
  owner_id: string;
  state: string;
  width?: number;
  height?: number;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new Error('invalid_request');
  }
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    throw new Error('request_too_large');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid_request');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error('request_too_large');
    }
    text += decoder.decode(value, { stream: true });
  }
  const parsed = JSON.parse(text + decoder.decode());
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('invalid_request');
  }
  return parsed as Record<string, unknown>;
}

function toBrowserPhotoUrl(value: unknown, objectPath: string, serviceUrl: string, publicUrl: string): string {
  if (typeof value !== 'string') throw new Error('sign_failed');
  const storage = new URL('/storage/v1/', serviceUrl);
  const browser = new URL(publicUrl);
  const signed = new URL(value, storage);
  const expected = `/object/sign/${PHOTO_BUCKET}/${objectPath}`;
  if (![storage.origin, browser.origin].includes(signed.origin)
    || signed.username || signed.password || signed.hash
    || ![expected, `/storage/v1${expected}`].includes(signed.pathname)
    || !signed.searchParams.get('token')) {
    throw new Error('sign_failed');
  }
  return new URL(`/storage/v1${expected}${signed.search}`, browser).href;
}

async function signReviewPhotos(
  rows: PhotoRow[],
  serviceUrl: string,
  publicUrl: string,
  key: string,
  fetcher: typeof fetch,
) {
  if (!rows.length) return [];
  for (const row of rows) {
    if (typeof row?.owner_id !== 'string' || !UUID_RE.test(row.owner_id)
      || typeof row?.id !== 'string' || !UUID_RE.test(row.id)) {
      throw new Error('sign_failed');
    }
  }
  const paths = rows.flatMap(row => [
    `${row.owner_id}/${row.id}/photo.jpg`,
    `${row.owner_id}/${row.id}/thumb.jpg`,
  ]);
  const storage = new URL(`/storage/v1/object/sign/${PHOTO_BUCKET}`, serviceUrl);
  const response = await fetcher(storage, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ paths, expiresIn: PHOTO_TTL_SECONDS }),
  });
  const values = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(values)) throw new Error('sign_failed');
  const byPath = new Map<string, { signedURL?: string; error?: string | null }>();
  for (const item of values) {
    if (item && typeof item.path === 'string') byPath.set(item.path, item);
  }
  return rows.map((row, index) => {
    const mainPath = paths[index * 2];
    const thumbPath = paths[index * 2 + 1];
    const main = byPath.get(mainPath) ?? values[index * 2];
    const thumb = byPath.get(thumbPath) ?? values[index * 2 + 1];
    if (!main || main.error || !thumb || thumb.error) throw new Error('sign_failed');
    return {
      id: row.id,
      width: row.width,
      height: row.height,
      url: toBrowserPhotoUrl(main.signedURL, mainPath, serviceUrl, publicUrl),
      thumb: toBrowserPhotoUrl(thumb.signedURL, thumbPath, serviceUrl, publicUrl),
    };
  });
}

export async function handleMeetReview(
  request: Request,
  env: Env,
  authorize: Authorize,
  fetcher = fetch,
): Promise<Response> {
  const origin = request.headers.get('origin') || '';
  const allowed = ALLOWED_ORIGINS.has(origin);
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-community-authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
  if (allowed) headers.set('Access-Control-Allow-Origin', origin);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

  if (origin && !allowed) return reply({ error: 'origin_denied' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const publicUrl = env('SUPABASE_URL')?.replace(/\/$/, '');
  if (!publicUrl) return reply({ error: 'service_unavailable' }, 503);

  // Verify the pinned site owner BEFORE reading the request body.
  const owner = await authorize(request, env, fetcher);
  if ('error' in owner) return reply({ error: owner.error }, owner.status);

  let input: Record<string, unknown>;
  try {
    input = await readJsonBody(request);
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'request_too_large') return reply({ error: 'request_too_large' }, 413);
    return reply({ error: 'invalid_request' }, 400);
  }

  const action = typeof input.action === 'string' ? input.action : '';
  if (!['access', 'list', 'detail', 'review'].includes(action)) {
    return reply({ error: 'invalid_request' }, 400);
  }

  let payload: Record<string, unknown> = {};
  if (action === 'list') {
    if (typeof input.status !== 'string' || !LIST_STATUSES.has(input.status)) {
      return reply({ error: 'invalid_request' }, 400);
    }
    if (input.before != null && (!Number.isSafeInteger(input.before) || (input.before as number) <= 0)) {
      return reply({ error: 'invalid_request' }, 400);
    }
    payload = { status: input.status, before: input.before ?? null };
  } else if (action === 'detail') {
    if (!Number.isSafeInteger(input.id) || (input.id as number) <= 0) {
      return reply({ error: 'invalid_request' }, 400);
    }
    payload = { id: input.id };
  } else if (action === 'review') {
    const reason = typeof input.reason === 'string' ? input.reason : null;
    if (
      !Number.isSafeInteger(input.id) || (input.id as number) <= 0
      || typeof input.status !== 'string' || !REVIEW_STATUSES.has(input.status)
      || typeof input.version !== 'string' || !VERSION_RE.test(input.version)
      || reason === null
      || reason.trim().length > 500
      || (input.status !== 'published' && !reason.trim())
    ) {
      return reply({ error: 'invalid_review' }, 400);
    }
    payload = { id: input.id, version: input.version, status: input.status, reason };
  }

  try {
    const rpc = await fetcher(`${owner.url}/rest/v1/rpc/meet_review_owner_api`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: {
        apikey: owner.key,
        Authorization: `Bearer ${owner.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_action: action, p_actor: owner.id, p_payload: payload }),
    });
    const data = await rpc.json().catch(() => null);
    if (!rpc.ok) {
      const code = typeof data?.code === 'string' ? data.code : '';
      if (code === '42501') return reply({ error: 'owner_required' }, 403);
      if (code === 'PT409') return reply({ error: 'post_changed' }, 409);
      if (code === 'P0002') return reply({ error: 'post_missing' }, 404);
      if (code === '22023') return reply({ error: 'invalid_review' }, 400);
      return reply({ error: 'review_unavailable' }, 503);
    }

    if (action === 'access') {
      return reply({ owner: true, pendingCount: Number(data?.pending_count) || 0 });
    }
    if (action === 'list') {
      return reply({
        posts: Array.isArray(data?.posts) ? data.posts : [],
        more: Boolean(data?.more),
        counts: data?.counts && typeof data.counts === 'object' ? data.counts : null,
      });
    }
    if (action === 'detail') {
      const snapshot = data?.snapshot;
      const version = typeof data?.version === 'string' ? data.version : '';
      if (!snapshot?.post || !VERSION_RE.test(version)) return reply({ error: 'post_missing' }, 404);
      const rows: PhotoRow[] = Array.isArray(snapshot.photos) ? snapshot.photos : [];
      if (rows.length > 6 || rows.some(row => row?.state !== 'ready')) {
        return reply({ error: 'photos_not_ready' }, 409);
      }
      const photos = await signReviewPhotos(rows, owner.url, publicUrl, owner.key, fetcher);
      const { owner_id: _owner, ...post } = snapshot.post;
      return reply({ post, contact: snapshot.contact ?? null, version, photos });
    }
    return reply({ ok: true });
  } catch {
    return reply({ error: 'review_unavailable' }, 503);
  }
}
