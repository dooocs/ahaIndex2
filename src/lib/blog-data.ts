// Build-time access and normalization for published blog posts (public.blog_posts).
// Reads only published versions; drafts and Excalidraw scene editor data are never exposed.
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  blogId,
  blogMediaIds,
  stripDiagramEditorData,
  type BlogNode,
  type BlogVersion,
} from './blog-content.ts';
import {
  beijingYearMonth,
  blogPostPath,
  deriveFallbackSlugSegment,
  extractBlogPlainText,
  isValidBlogSlugPath,
  resolveUniqueBlogSlug,
  splitBlogSlug,
} from './blog-slug.ts';
import { firstBlogCoverMedia, type BlogCover } from './blog-render.ts';
import { fetchAllRows, isMissingRelationError } from './queries.ts';

export interface BlogPostRow {
  id: string;
  slug?: string | null;
  published: unknown;
  published_at: string | null;
  published_updated_at?: string | null;
}

export type BlogPostSource = 'supabase' | 'editorial';
export type BlogInteractiveGuide = 'apple-gift-card' | 'perfect-pixel';

export interface StaticBlogPost {
  id: string;
  /** Full two-level slug path without leading slash, e.g. "2026/interesting-websites". */
  slug: string;
  year: string;
  slugName: string;
  /** Site path with leading slash, e.g. "/blog/2026/interesting-websites". */
  path: string;
  publishedAt: string;
  publishedUpdatedAt: string;
  title: string;
  summary: string;
  tags: string[];
  doc: BlogNode;
  mediaIds: string[];
  cover: BlogCover | null;
  plainText: string;
  excerpt: string;
  source?: BlogPostSource;
  interactiveGuide?: BlogInteractiveGuide;
}

function defaultWarn(message: string) {
  console.log(process.env.GITHUB_ACTIONS ? `::warning::${message}` : `[blog] ${message}`);
}

function isPermissionOrMissingColumnError(error: unknown): { missingColumn: boolean; permissionDenied: boolean } {
  if (typeof error !== 'object' || error === null) return { missingColumn: false, permissionDenied: false };
  const err = error as { code?: string; message?: string };
  const missingColumn = err.code === '42703' || Boolean(err.message?.includes('does not exist'));
  const permissionDenied = err.code === '42501' || Boolean(err.message?.includes('permission denied'));
  return { missingColumn, permissionDenied };
}

function asBlogVersion(raw: unknown): BlogVersion | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const tags = Array.isArray(obj.tags)
    ? [...new Set(obj.tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean))]
    : [];
  const doc = obj.doc;
  if (!title || !doc || typeof doc !== 'object' || Array.isArray(doc) || (doc as BlogNode).type !== 'doc') {
    return null;
  }
  const slug = typeof obj.slug === 'string' && obj.slug.trim() ? obj.slug.trim() : undefined;
  return stripDiagramEditorData({
    title,
    summary,
    tags,
    doc: doc as BlogNode,
    ...(slug ? { slug } : {}),
  });
}

function buildExcerpt(summary: string, plainText: string): string {
  const source = summary || plainText;
  if (source.length <= 160) return source;
  return `${source.slice(0, 157).trimEnd()}…`;
}

export function parsePublishedBlogRows(
  rows: BlogPostRow[],
  warn: (message: string) => void = defaultWarn,
): StaticBlogPost[] {
  // Stable order for fallback slug deduplication: oldest first, then id.
  const validRows = rows
    .filter((row) => {
      if (!row || typeof row.id !== 'string' || !blogId.test(row.id) || !row.published_at) {
        return false;
      }
      if (!asBlogVersion(row.published)) {
        warn(`跳过格式异常的已发布博客 ${row.id}`);
        return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(a.published_at!) - Date.parse(b.published_at!) || a.id.localeCompare(b.id));

  const takenSlugs = new Set<string>();
  for (const row of validRows) {
    if (isValidBlogSlugPath(row.slug)) {
      takenSlugs.add(row.slug.toLowerCase());
    }
  }

  const posts: StaticBlogPost[] = [];
  const assignedSlugs = new Set<string>();

  for (const row of validRows) {
    const version = asBlogVersion(row.published)!;
    const publishedAt = row.published_at!;
    const publishedUpdatedAt = row.published_updated_at || publishedAt;
    const { year, month } = beijingYearMonth(publishedAt);

    let fullSlug: string;
    if (isValidBlogSlugPath(row.slug) && !assignedSlugs.has(row.slug.toLowerCase())) {
      fullSlug = row.slug.toLowerCase();
    } else {
      const base = version.slug || deriveFallbackSlugSegment({
        id: row.id,
        title: version.title,
        summary: version.summary,
        tags: version.tags,
        doc: version.doc,
      });
      fullSlug = resolveUniqueBlogSlug(year, base, month, new Set([...takenSlugs, ...assignedSlugs]));
      warn(`博客 ${row.id} 尚未设置有效 slug，构建期临时使用 /blog/${fullSlug}`);
    }

    assignedSlugs.add(fullSlug);
    const parts = splitBlogSlug(fullSlug)!;
    const plainText = extractBlogPlainText(version.doc, 2400);

    posts.push({
      id: row.id,
      slug: fullSlug,
      year: parts.year,
      slugName: parts.slug,
      path: blogPostPath(fullSlug),
      publishedAt,
      publishedUpdatedAt,
      title: version.title,
      summary: version.summary,
      tags: version.tags,
      doc: version.doc,
      mediaIds: blogMediaIds(version.doc),
      cover: firstBlogCoverMedia(row.id, version.doc),
      plainText,
      excerpt: buildExcerpt(version.summary, plainText),
    });
  }

  return posts.sort((a, b) => {
    const timeDiff = Date.parse(b.publishedUpdatedAt) - Date.parse(a.publishedUpdatedAt);
    return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id);
  });
}

export async function fetchPublishedBlogPosts(
  db: SupabaseClient,
  warn: (message: string) => void = defaultWarn,
): Promise<StaticBlogPost[]> {
  const selectColumns = (columns: string) =>
    fetchAllRows<BlogPostRow>((from, to) =>
      db
        .from('blog_posts')
        .select(columns)
        .not('published_at', 'is', null)
        .not('published', 'is', null)
        .order('published_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to) as unknown as PromiseLike<{ data: BlogPostRow[] | null; error: any }>,
    );

  try {
    const rows = await selectColumns('id, slug, published, published_at, published_updated_at');
    return parsePublishedBlogRows(rows, warn);
  } catch (error) {
    if (isMissingRelationError(error)) {
      warn('blog_posts 表尚不存在，跳过博客静态文章生成');
      return [];
    }
    const { missingColumn, permissionDenied } = isPermissionOrMissingColumnError(error);
    if (missingColumn) {
      warn('blog_posts 缺少 slug/published_updated_at 列，回退到兼容列读取（请运行 sql/blog/20261223120000_blog_slug.sql）');
      try {
        const rows = await selectColumns('id, published, published_at');
        return parsePublishedBlogRows(rows, warn);
      } catch (fallbackError) {
        if (isMissingRelationError(fallbackError)) return [];
        throw fallbackError;
      }
    }
    if (permissionDenied) {
      warn('当前构建密钥无权读取 blog_posts，博客静态页已降级为空（合并库构建请使用 service_role 密钥）');
      return [];
    }
    throw error;
  }
}

export function mergePublishedBlogPosts(
  dbPosts: StaticBlogPost[],
  editorialPosts: StaticBlogPost[],
): StaticBlogPost[] {
  const takenSlugs = new Set(dbPosts.map((post) => post.slug.toLowerCase()));
  const merged: StaticBlogPost[] = [
    ...dbPosts.map((post) => ({ ...post, source: post.source ?? ('supabase' as const) })),
    ...editorialPosts
      .filter((post) => !takenSlugs.has(post.slug.toLowerCase()))
      .map((post) => ({ ...post, source: 'editorial' as const })),
  ];
  return merged.sort((a, b) => {
    const timeDiff = Date.parse(b.publishedUpdatedAt) - Date.parse(a.publishedUpdatedAt);
    return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id);
  });
}

export function blogTagSummary(posts: StaticBlogPost[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.keys()]
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
    .map((tag) => ({ tag, count: counts.get(tag)! }));
}
