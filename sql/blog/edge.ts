import { BLOG_REQUEST_LIMIT, blogId, blogMediaIds, blogMediaSize, blogMediaType,
  normalizeBlogVersion, stripDiagramEditorData, type BlogNode, type BlogVersion } from '../../src/lib/blog-content.ts';
import {
  beijingYearMonth,
  resolveUniqueBlogSlug,
  splitBlogSlug,
  translateBlogSlugWithLlm,
} from '../../src/lib/blog-slug.ts';
import { blogStorage } from './storage.ts';

type Env = (name: string) => string | undefined;
type Authorize = (request: Request, env: Env, fetcher: typeof fetch) => Promise<
  { id: string; url: string; key: string } | { error: string; status: number }>;

async function readBody(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error('invalid_request');
  if (Number(request.headers.get('content-length')) > BLOG_REQUEST_LIMIT) throw new Error('request_too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid_request');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > BLOG_REQUEST_LIMIT) {
      await reader.cancel();
      throw new Error('request_too_large');
    }
    text += decoder.decode(value, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode());
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid_request');
  return data;
}

const secondsForRead = 24 * 60 * 60;
type BlogStorage = ReturnType<typeof blogStorage>;

async function signedMedia(storage: BlogStorage, post: string, version: BlogVersion | null, isPublic: boolean) {
  const ids = version ? blogMediaIds(version.doc) : [];
  return ids.length ? storage.reads(post, ids, isPublic ? secondsForRead : 2 * 60 * 60) : [];
}

async function triggerBlogDeploy(env: Env, fetcher: typeof fetch, payload: { id: string; slug?: string }): Promise<boolean> {
  const token = env('GITHUB_BLOG_DISPATCH_TOKEN')?.trim();
  if (!token) return false;
  const repo = env('GITHUB_BLOG_REPO')?.trim() || 'dooocs/ahaIndex2';
  try {
    const response = await fetcher(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'amazingindex-blog-edge',
      },
      body: JSON.stringify({
        event_type: 'blog-updated',
        client_payload: {
          id: payload.id,
          ...(payload.slug ? { slug: payload.slug } : {}),
        },
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function handleBlog(request: Request, env: Env, authorize: Authorize, fetcher = fetch) {
  const origin = request.headers.get('origin') || '';
  const allowed = ['https://www.amazingindex.com', 'https://amazingindex.com'].includes(origin);
  const headers = new Headers({
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-community-authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
  if (allowed) headers.set('Access-Control-Allow-Origin', origin);
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers });
  if (origin && !allowed) return reply({ error: 'origin_denied' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const publicUrl = env('SUPABASE_URL');
  const url = env('SUPABASE_LOCAL_URL') || publicUrl;
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !publicUrl || !key) return reply({ error: 'service_unavailable' }, 503);
  const rpc = async (p_action: string, params = {}) => {
    const response = await fetcher(url + '/rest/v1/rpc/blog_api', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_action, ...params }),
    });
    if (!response.ok) throw new Error('service_unavailable');
    return response.json();
  };
  const storage = blogStorage(url, publicUrl, key, fetcher);

  try {
    const input = await readBody(request);
    const action = input.action;
    if (action === 'list') {
      const rawPosts = await rpc('list');
      if (!Array.isArray(rawPosts)) return reply([]);
      const coverEntries = rawPosts.flatMap((post: Record<string, unknown>) => {
        const id = typeof post?.id === 'string' && blogId.test(post.id) ? post.id : null;
        const coverMedia = post?.coverMedia && typeof post.coverMedia === 'object'
          ? post.coverMedia as Record<string, unknown> : null;
        const mediaId = typeof coverMedia?.mediaId === 'string' ? coverMedia.mediaId : null;
        const type = mediaId ? blogMediaType(mediaId) : null;
        if (!id || !mediaId || !type?.startsWith('image/')) return [];
        return [{ id, mediaId, path: `${id}/${mediaId}`, alt: typeof coverMedia?.alt === 'string' ? coverMedia.alt : '' }];
      });
      const signed = coverEntries.length
        ? await storage.signPaths(coverEntries.map(entry => entry.path), secondsForRead).catch(() => new Map<string, string>())
        : new Map<string, string>();
      const coverByPost = new Map<string, { id: string; url: string; alt: string }>();
      for (const entry of coverEntries) {
        const url = signed.get(entry.path);
        if (url) coverByPost.set(entry.id, { id: entry.mediaId, url, alt: entry.alt });
      }
      return reply(rawPosts.map((post: Record<string, unknown>) => {
        const { coverMedia: _omitted, ...publicPost } = post;
        const cover = typeof post.id === 'string' ? coverByPost.get(post.id) : undefined;
        return cover ? { ...publicPost, cover } : publicPost;
      }));
    }
    if (action === 'read') {
      if (typeof input.id !== 'string' || !blogId.test(input.id)) throw new Error('invalid_request');
      const post = await rpc('read', { p_id: input.id });
      if (!post) return reply({ error: 'not_found' }, 404);
      const published = post.published ? stripDiagramEditorData(post.published) : post.published;
      return reply({ ...post, published, media: await signedMedia(storage, input.id, post.published, true) });
    }

    const owner = await authorize(request, env, fetcher);
    if ('error' in owner) return reply({ error: owner.error }, owner.status);
    if (action === 'access') return reply({ owner: true });
    if (action === 'drafts') return reply(await rpc('drafts', { p_actor: owner.id }));
    if (action === 'suggest_slug') {
      const id = typeof input.id === 'string' && blogId.test(input.id) ? input.id : undefined;
      const title = typeof input.title === 'string' ? input.title.slice(0, 160) : '';
      const summary = typeof input.summary === 'string' ? input.summary.slice(0, 500) : '';
      const tags = Array.isArray(input.tags)
        ? input.tags.filter((tag: unknown): tag is string => typeof tag === 'string').slice(0, 12)
        : [];
      const doc = input.doc && typeof input.doc === 'object' && !Array.isArray(input.doc)
        ? input.doc as BlogNode : null;
      const publishedAt = typeof input.publishedAt === 'string' ? input.publishedAt : null;
      const { year, month } = beijingYearMonth(publishedAt);
      const translated = await translateBlogSlugWithLlm({ id, title, summary, tags, doc }, env, fetcher);
      const existing = await rpc('slugs', { ...(id ? { p_id: id } : {}), p_actor: owner.id }).catch(() => []);
      const existingList = Array.isArray(existing) ? existing.filter((s): s is string => typeof s === 'string') : [];
      const uniquePath = resolveUniqueBlogSlug(year, translated.segment, month, existingList);
      const parts = splitBlogSlug(uniquePath);
      return reply({
        slug: parts?.slug ?? translated.segment,
        path: uniquePath,
        year: parts?.year ?? year,
        source: translated.source,
      });
    }
    const id = input.id;
    if (typeof id !== 'string' || !blogId.test(id)) throw new Error('invalid_request');
    const params = { p_id: id, p_actor: owner.id };
    if (action === 'edit') {
      const post = await rpc('edit', params);
      return reply(post ? { ...post, media: await signedMedia(storage, id, post.draft ?? post.published, false) } : null);
    }
    if (action === 'upload') {
      const type = typeof input.media === 'string' ? blogMediaType(input.media) : null;
      if (!type || !Number.isSafeInteger(input.size) || input.size <= 0) throw new Error('invalid_request');
      if (input.size > blogMediaSize(type)) throw new Error('media_too_large');
      return reply(await storage.upload(id, input.media));
    }
    if (action !== 'save' && action !== 'publish') throw new Error('invalid_request');
    if (!Number.isInteger(input.revision) || input.revision < 0 || input.revision >= 2147483647) {
      throw new Error('invalid_request');
    }
    const version = normalizeBlogVersion(input.version, action === 'publish');
    const ids = blogMediaIds(version.doc);
    if (ids.length) {
      for (let i = 0; i < ids.length; i += 8) {
        const present = await Promise.all(ids.slice(i, i + 8).map(media => storage.present(id, media)));
        if (!present.every(Boolean)) return reply({ error: 'missing_media' }, 422);
      }
    }

    let versionToWrite: BlogVersion = version;
    const autoGeneratedSlug = action === 'publish' && !version.slug;
    if (autoGeneratedSlug) {
      const translated = await translateBlogSlugWithLlm(
        { id, title: version.title, summary: version.summary, tags: version.tags, doc: version.doc },
        env,
        fetcher,
      );
      versionToWrite = { ...version, slug: translated.segment };
    }

    let saved = await rpc(action, { ...params, p_revision: input.revision, p_version: versionToWrite });
    if (saved?.error === 'slug_conflict') {
      const existing = await rpc('slugs', params).catch(() => []);
      const existingList = Array.isArray(existing) ? existing.filter((s): s is string => typeof s === 'string') : [];
      const conflictParts = typeof saved.slug === 'string' ? splitBlogSlug(saved.slug) : null;
      const nowYm = beijingYearMonth();
      const targetYear = conflictParts?.year ?? nowYm.year;
      const baseSegment = versionToWrite.slug || conflictParts?.slug || 'post';
      const suggestedPath = resolveUniqueBlogSlug(targetYear, baseSegment, nowYm.month, existingList);
      const suggestedSegment = splitBlogSlug(suggestedPath)?.slug ?? baseSegment;
      if (autoGeneratedSlug) {
        versionToWrite = { ...versionToWrite, slug: suggestedSegment };
        saved = await rpc(action, { ...params, p_revision: input.revision, p_version: versionToWrite });
      } else {
        return reply({ error: 'slug_conflict', slug: saved.slug, suggested: suggestedSegment, suggestedPath }, 409);
      }
    }
    if (saved?.error === 'slug_conflict') {
      return reply({ error: 'slug_conflict', slug: saved.slug }, 409);
    }
    if (saved?.error) return reply({ error: 'revision_conflict' }, 409);
    const deployTriggered = action === 'publish'
      ? await triggerBlogDeploy(env, fetcher, { id, slug: typeof saved.slug === 'string' ? saved.slug : undefined })
      : false;
    return reply({
      revision: saved.revision,
      updatedAt: saved.updated_at,
      ...(typeof saved.slug === 'string' ? { slug: saved.slug } : {}),
      ...(action === 'publish' ? { deployTriggered } : {}),
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'media_too_large' || code === 'request_too_large') return reply({ error: code }, 413);
    if (code === 'media_unavailable') return reply({ error: code }, 503);
    if (code === 'too_many_media' || code === 'too_many_bookmarks') return reply({ error: code }, 422);
    if (code === 'invalid_slug') return reply({ error: 'invalid_slug' }, 400);
    if (code === 'invalid_request' || error instanceof SyntaxError || error instanceof URIError) {
      return reply({ error: 'invalid_request' }, 400);
    }
    return reply({ error: 'service_unavailable' }, 503);
  }
}
