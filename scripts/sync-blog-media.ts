// Incrementally downloads media files referenced by PUBLISHED blog posts from
// the private Supabase Storage bucket (blog-media) into a staging directory
// (<out>/blog/media/<post_id>/<media_id>) when they are not yet present in the
// OSS bucket inventory. Draft-only media are never read or published.
//
// Usage:
//   node --experimental-strip-types --no-warnings --env-file-if-exists=.env \
//     scripts/sync-blog-media.ts --inventory .deploy/remote.json --out .deploy/blog-media
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { BLOG_MEDIA_BUCKET, blogMediaType } from '../src/lib/blog-content.ts';
import { parsePublishedBlogRows, type BlogPostRow } from '../src/lib/blog-data.ts';
import { readInventory } from './lib/inventory.mjs';

export interface SyncBlogMediaOptions {
  supabaseUrl: string;
  supabaseKey: string;
  inventory: Map<string, string | null>;
  outDir: string;
  fetcher?: typeof fetch;
  log?: (message: string) => void;
}

export interface SyncBlogMediaResult {
  posts: number;
  referenced: number;
  skipped: number;
  downloaded: number;
  failed: string[];
}

async function fetchPublishedBlogRowsRest(
  supabaseUrl: string,
  supabaseKey: string,
  fetcher: typeof fetch,
  log: (message: string) => void,
): Promise<BlogPostRow[]> {
  const base = supabaseUrl.replace(/\/+$/, '');
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  async function queryWithColumns(columns: string): Promise<BlogPostRow[]> {
    const rows: BlogPostRow[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const url = new URL(`${base}/rest/v1/blog_posts`);
      url.searchParams.set('select', columns);
      url.searchParams.set('published_at', 'not.is.null');
      url.searchParams.set('published', 'not.is.null');
      url.searchParams.set('order', 'published_at.desc,id.asc');
      url.searchParams.set('offset', String(offset));
      url.searchParams.set('limit', String(pageSize));
      const res = await fetcher(url, { headers, signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const err = Object.assign(new Error(body?.message || `HTTP ${res.status}`), {
          status: res.status,
          code: body?.code,
        });
        throw err;
      }
      const batch = await res.json();
      if (!Array.isArray(batch) || batch.length === 0) break;
      rows.push(...batch);
      if (batch.length < pageSize) break;
    }
    return rows;
  }

  try {
    return await queryWithColumns('id,slug,published,published_at,published_updated_at');
  } catch (error: any) {
    if (error?.code === '42P01' || error?.code === 'PGRST205' || error?.status === 404) {
      log('[blog-media] blog_posts table not found; skipping media sync');
      return [];
    }
    if (error?.code === '42703') {
      return await queryWithColumns('id,published,published_at');
    }
    if (error?.code === '42501' || error?.status === 401 || error?.status === 403) {
      log('[blog-media] build key cannot read blog_posts; skipping media sync');
      return [];
    }
    throw error;
  }
}

async function downloadPrivateMedia(
  supabaseUrl: string,
  supabaseKey: string,
  postId: string,
  mediaId: string,
  fetcher: typeof fetch,
): Promise<Uint8Array | null> {
  const base = supabaseUrl.replace(/\/+$/, '');
  const objectPath = `${encodeURIComponent(postId)}/${encodeURIComponent(mediaId)}`;
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };
  const candidates = [
    `${base}/storage/v1/object/authenticated/${BLOG_MEDIA_BUCKET}/${objectPath}`,
    `${base}/storage/v1/object/${BLOG_MEDIA_BUCKET}/${objectPath}`,
  ];
  for (const endpoint of candidates) {
    const res = await fetcher(endpoint, { headers, signal: AbortSignal.timeout(60000) });
    if (res.ok) {
      return new Uint8Array(await res.arrayBuffer());
    }
    if (res.status !== 404 && res.status !== 400) {
      throw new Error(`Storage download failed (${res.status}) for ${postId}/${mediaId}`);
    }
  }
  return null;
}

export async function syncBlogMedia({
  supabaseUrl,
  supabaseKey,
  inventory,
  outDir,
  fetcher = fetch,
  log = console.info,
}: SyncBlogMediaOptions): Promise<SyncBlogMediaResult> {
  await rm(outDir, { recursive: true, force: true });
  const rows = await fetchPublishedBlogRowsRest(supabaseUrl, supabaseKey, fetcher, log);
  const posts = parsePublishedBlogRows(rows, log);

  const refs: { postId: string; mediaId: string; key: string }[] = [];
  const seen = new Set<string>();
  for (const post of posts) {
    for (const mediaId of post.mediaIds) {
      if (!blogMediaType(mediaId)) continue;
      const key = `blog/media/${post.id}/${mediaId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({ postId: post.id, mediaId, key });
    }
  }

  let skipped = 0;
  let downloaded = 0;
  const failed: string[] = [];

  for (const ref of refs) {
    if (inventory.has(ref.key)) {
      skipped++;
      continue;
    }
    try {
      const bytes = await downloadPrivateMedia(supabaseUrl, supabaseKey, ref.postId, ref.mediaId, fetcher);
      if (!bytes || bytes.length === 0) {
        log(`[blog-media] missing storage object: ${ref.postId}/${ref.mediaId}`);
        failed.push(ref.key);
        continue;
      }
      const target = path.join(outDir, ref.key);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, bytes);
      downloaded++;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log(`[blog-media] download error for ${ref.key}: ${message}`);
      failed.push(ref.key);
    }
  }

  log(`[blog-media] posts=${posts.length} referenced=${refs.length} downloaded=${downloaded} skipped=${skipped} failed=${failed.length}`);
  return { posts: posts.length, referenced: refs.length, skipped, downloaded, failed };
}

async function main() {
  const { values } = parseArgs({
    options: {
      inventory: { type: 'string' },
      out: { type: 'string', default: '.deploy/blog-media' },
    },
  });
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    console.info('[blog-media] SUPABASE_URL or key not set; skipping');
    return;
  }
  const inventory = values.inventory ? await readInventory(values.inventory) : new Map<string, string | null>();
  await syncBlogMedia({
    supabaseUrl,
    supabaseKey,
    inventory,
    outDir: path.resolve(values.out!),
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
