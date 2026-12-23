import { isFeedBuild } from '../lib/build-scope';
import { getPublishedBlogPosts, type StaticBlogPost } from '../lib/data';
import { absoluteUrl, renderUrlset, type SitemapEntry } from '../lib/sitemap';

export async function GET() {
  let posts: StaticBlogPost[] = [];
  if (!isFeedBuild()) {
    try {
      posts = await getPublishedBlogPosts();
    } catch (error) {
      if (!import.meta.env.DEV) throw error;
    }
  }

  const latestMod = posts[0]?.publishedUpdatedAt?.slice(0, 10);
  const entries: SitemapEntry[] = [
    latestMod ? { url: absoluteUrl('/blog'), lastmod: latestMod } : { url: absoluteUrl('/blog') },
    ...posts
      .map((post) => ({
        url: absoluteUrl(post.path),
        lastmod: (post.publishedUpdatedAt || post.publishedAt).slice(0, 10),
      }))
      .sort((a, b) => a.url.localeCompare(b.url)),
  ];

  return new Response(renderUrlset(entries), {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
}
