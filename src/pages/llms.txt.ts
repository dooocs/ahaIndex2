import dealsSnapshot from '../data/deals.json';
import freeResourcesSnapshot from '../data/free-resources.json';
import { buildVerifiedDealsApiPayload, renderLlmsTxt } from '../lib/ai-index';
import { getEditorialBlogPosts } from '../lib/blog-editorial';
import { isFeedBuild } from '../lib/build-scope';
import { getPublishedBlogPosts, type StaticBlogPost } from '../lib/data';
import type { DealCatalog } from '../lib/deals';

export async function GET() {
  const payload = buildVerifiedDealsApiPayload({
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot as DealCatalog,
  });

  let posts: StaticBlogPost[] = getEditorialBlogPosts();
  if (!isFeedBuild()) {
    try {
      posts = await getPublishedBlogPosts();
    } catch (error) {
      if (!import.meta.env.DEV) throw error;
    }
  }

  return new Response(renderLlmsTxt({ payload, posts }), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}
