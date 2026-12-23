#!/usr/bin/env node
// Translates and backfills semantic <YYYY>/<slug> paths for existing published
// blog posts that have no slug yet or still use a placeholder (post-<uuid8>).
//
// Usage:
//   node --experimental-strip-types --env-file-if-exists=.env scripts/backfill-blog-slugs.mjs
//   node --experimental-strip-types --env-file-if-exists=.env scripts/backfill-blog-slugs.mjs --apply
//   node --experimental-strip-types --env-file-if-exists=.env scripts/backfill-blog-slugs.mjs --all --map overrides.json --apply
//
// Environment:
//   SUPABASE_URL                  Consolidated Supabase origin
//   SUPABASE_SERVICE_ROLE_KEY     Service-role key (or SUPABASE_BUILD_KEY)
//   DEEPSEEK_API_KEY / OPENAI_API_KEY / GH_MODELS_TOKEN / BLOG_SLUG_LLM_*   Optional LLM translator
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import {
  beijingYearMonth,
  isPlaceholderBlogSlug,
  isValidBlogSlugPath,
  normalizeBlogSlugSegment,
  resolveUniqueBlogSlug,
  splitBlogSlug,
  translateBlogSlugWithLlm,
} from '../src/lib/blog-slug.ts';

const { values } = parseArgs({
  options: {
    apply: { type: 'boolean', default: false },
    all: { type: 'boolean', default: false },
    map: { type: 'string' },
  },
});

const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_BUILD_KEY || '').trim();
if (!url || !key) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const overrides = values.map ? JSON.parse(await readFile(values.map, 'utf8')) : {};
const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  'Content-Type': 'application/json',
};

const listRes = await fetch(
  `${url}/rest/v1/blog_posts?select=id,slug,published,published_at&published_at=not.is.null&order=published_at.asc,id.asc`,
  { headers, signal: AbortSignal.timeout(20000) },
);
if (!listRes.ok) {
  console.error(`Failed to query blog_posts: HTTP ${listRes.status} ${await listRes.text()}`);
  process.exit(1);
}
const posts = await listRes.json();
if (!Array.isArray(posts) || posts.length === 0) {
  console.log('[backfill-blog-slugs] No published posts found.');
  process.exit(0);
}

const taken = new Set(
  posts
    .filter((post) => isValidBlogSlugPath(post.slug) && !isPlaceholderBlogSlug(post.slug) && !values.all)
    .map((post) => post.slug.toLowerCase()),
);

const plan = [];
for (const post of posts) {
  const needsSlug = values.all || !isValidBlogSlugPath(post.slug) || isPlaceholderBlogSlug(post.slug) || Object.hasOwn(overrides, post.id);
  if (!needsSlug) continue;
  const published = post.published && typeof post.published === 'object' ? post.published : {};
  const { year, month } = beijingYearMonth(post.published_at);
  let segment = '';
  let source = 'override';
  if (typeof overrides[post.id] === 'string' && overrides[post.id].trim()) {
    segment = normalizeBlogSlugSegment(overrides[post.id], 64);
  }
  if (!segment) {
    const translated = await translateBlogSlugWithLlm(
      {
        id: post.id,
        title: typeof published.title === 'string' ? published.title : '',
        summary: typeof published.summary === 'string' ? published.summary : '',
        tags: Array.isArray(published.tags) ? published.tags : [],
        doc: published.doc ?? null,
      },
      (name) => process.env[name],
    );
    segment = translated.segment;
    source = translated.source;
  }
  const nextSlug = resolveUniqueBlogSlug(year, segment, month, taken);
  taken.add(nextSlug.toLowerCase());
  plan.push({
    id: post.id,
    title: String(published.title || ''),
    from: post.slug || '(none)',
    to: nextSlug,
    source,
    published,
  });
}

if (!plan.length) {
  console.log('[backfill-blog-slugs] All published posts already have semantic slugs.');
  process.exit(0);
}

for (const item of plan) {
  console.log(`${item.id}  ${item.from}  ->  /blog/${item.to}  [${item.source}]  ${item.title}`);
}

if (!values.apply) {
  console.log(`\nDry run complete (${plan.length} post(s)). Re-run with --apply to persist changes.`);
  process.exit(0);
}

for (const item of plan) {
  const segment = splitBlogSlug(item.to)?.slug ?? '';
  const nextPublished = segment ? { ...item.published, slug: segment } : item.published;
  const patchRes = await fetch(`${url}/rest/v1/blog_posts?id=eq.${encodeURIComponent(item.id)}`, {
    method: 'PATCH',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({ slug: item.to, published: nextPublished }),
    signal: AbortSignal.timeout(15000),
  });
  if (!patchRes.ok) {
    console.error(`Failed to update ${item.id}: HTTP ${patchRes.status} ${await patchRes.text()}`);
    process.exit(1);
  }
  console.log(`✅ updated ${item.id} -> ${item.to}`);
}
