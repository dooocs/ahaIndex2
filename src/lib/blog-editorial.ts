// Repo-managed editorial SSG blog posts (normalized to StaticBlogPost).
// Merged into getPublishedBlogPosts() alongside Supabase public.blog_posts;
// Supabase posts win on slug collision so online editing can override any post.
import {
  blogId,
  blogMediaIds,
  normalizeBlogVersion,
  stripDiagramEditorData,
} from './blog-content.ts';
import type { BlogNode } from './blog-content.ts';
import type { StaticBlogPost } from './blog-data.ts';
import { firstBlogCoverMedia, type BlogCover } from './blog-render.ts';

import {
  blogPostPath,
  extractBlogPlainText,
  isValidBlogSlugPath,
  splitBlogSlug,
} from './blog-slug.ts';
import type { EditorialBlogInput } from '../data/blog/types.ts';
import { WAVE1_EDITORIAL_POSTS } from '../data/blog/wave1/index.ts';
import { WAVE2_EDITORIAL_POSTS } from '../data/blog/wave2/index.ts';

const ALL_EDITORIAL_POSTS: readonly EditorialBlogInput[] = [
  ...WAVE1_EDITORIAL_POSTS,
  ...WAVE2_EDITORIAL_POSTS,
];

/** Repo-managed cover at public/blog/covers/<slugName>.webp (1280x720); a doc-embedded media cover wins. */
function editorialCover(id: string, slugName: string, title: string, doc: BlogNode): BlogCover {
  return firstBlogCoverMedia(id, doc) ?? { id, url: `/blog/covers/${slugName}.webp`, alt: `${title} 封面插画` };
}

function buildExcerpt(summary: string, plainText: string): string {
  const source = summary || plainText;
  if (source.length <= 160) return source;
  return `${source.slice(0, 157).trimEnd()}…`;
}

export function buildEditorialBlogPosts(inputs: readonly EditorialBlogInput[]): StaticBlogPost[] {
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const posts: StaticBlogPost[] = [];

  for (const item of inputs) {
    if (!blogId.test(item.id)) {
      throw new Error(`Invalid editorial blog post UUID: ${item.id}`);
    }
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate editorial blog post ID: ${item.id}`);
    }
    seenIds.add(item.id);

    const slug = item.slug.trim().toLowerCase();
    if (!isValidBlogSlugPath(slug)) {
      throw new Error(`Invalid editorial blog slug path: ${item.slug}`);
    }
    if (seenSlugs.has(slug)) {
      throw new Error(`Duplicate editorial blog slug path: ${slug}`);
    }
    seenSlugs.add(slug);

    const parts = splitBlogSlug(slug)!;
    const normalized = stripDiagramEditorData(
      normalizeBlogVersion(
        {
          title: item.title,
          summary: item.summary,
          tags: item.tags,
          doc: item.doc,
          slug: parts.slug,
        },
        true,
      ),
    );
    const publishedAt = item.publishedAt;
    const publishedUpdatedAt = item.publishedUpdatedAt || publishedAt;
    const plainText = extractBlogPlainText(normalized.doc, 8000);

    posts.push({
      id: item.id,
      slug,
      year: parts.year,
      slugName: parts.slug,
      path: blogPostPath(slug),
      publishedAt,
      publishedUpdatedAt,
      title: normalized.title,
      summary: normalized.summary,
      tags: normalized.tags,
      doc: normalized.doc,
      mediaIds: blogMediaIds(normalized.doc),
      cover: item.cover
        ? { id: item.id, url: item.cover.url, alt: item.cover.alt }
        : editorialCover(item.id, parts.slug, normalized.title, normalized.doc),
      plainText,
      excerpt: buildExcerpt(normalized.summary, plainText),
      source: 'editorial',
      ...(item.interactiveGuide ? { interactiveGuide: item.interactiveGuide } : {}),
    });
  }

  return posts.sort((a, b) => {
    const timeDiff = Date.parse(b.publishedUpdatedAt) - Date.parse(a.publishedUpdatedAt);
    return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id);
  });
}

let cachedEditorialPosts: StaticBlogPost[] | null = null;

export function getEditorialBlogPosts(): StaticBlogPost[] {
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
    return buildEditorialBlogPosts(ALL_EDITORIAL_POSTS);
  }
  if (!cachedEditorialPosts) {
    cachedEditorialPosts = buildEditorialBlogPosts(ALL_EDITORIAL_POSTS);
  }
  return cachedEditorialPosts;
}
