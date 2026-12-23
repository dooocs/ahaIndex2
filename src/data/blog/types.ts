import type { BlogNode } from '../../lib/blog-content.ts';
import type { BlogInteractiveGuide } from '../../lib/blog-data.ts';

export interface EditorialBlogInput {
  /** Stable deterministic UUID v4 (used by Giscus comments and static identity). */
  id: string;
  /** Two-level slug path without leading slash, e.g. "2026/us-apple-gift-card-guide". */
  slug: string;
  publishedAt: string;
  publishedUpdatedAt?: string;
  title: string;
  summary: string;
  tags: string[];
  doc: BlogNode;
  interactiveGuide?: BlogInteractiveGuide;
  /** Override the default /blog/covers/<slug>.webp cover. */
  cover?: { url: string; alt: string };
}
