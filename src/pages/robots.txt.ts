import { deployedArticleSitemapYears, isBlogBuild, isFeedBuild } from '../lib/build-scope';
import { getAllDates, getArticleRouteItemsFor } from '../lib/data';
import { curatedHomeArticleIds, loadSeoArticleRoutes } from '../lib/seo-routes.mjs';
import { absoluteUrl, getArticleSitemapYears, getSitemapIndexEntries, uniqueArticleItems } from '../lib/sitemap';

export async function GET() {
  // The dev server can serve robots.txt before a database is configured.
  const seoRoutes = loadSeoArticleRoutes();
  let years: string[] = [];
  if (!import.meta.env.DEV && !isFeedBuild() && !isBlogBuild()) {
    if (seoRoutes.retire_unlisted_articles) {
      const indexable = curatedHomeArticleIds(seoRoutes);
      const items = indexable.length > 0 ? uniqueArticleItems(await getArticleRouteItemsFor(indexable)) : [];
      years = getArticleSitemapYears(items);
    } else {
      const dates = await getAllDates();
      const deployedYears = deployedArticleSitemapYears();
      years = [...new Set([...dates.map((date) => date.slice(0, 4)), ...(deployedYears ?? [])])].sort();
    }
  }
  const sitemaps = getSitemapIndexEntries([], years);
  const body = [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${absoluteUrl('/sitemap.xml')}`,
    ...sitemaps.map(({ url }) => `Sitemap: ${url}`),
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}
