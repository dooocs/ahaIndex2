import { deployedEditionDates, isDailyBuild } from '../lib/build-scope';
import { getBuildDates } from '../lib/data';
import { absoluteUrl, getSitemapIndexEntries } from '../lib/sitemap';

export async function GET() {
  // The dev server can serve robots.txt before a database is configured.
  const dates = import.meta.env.DEV ? [] : await getBuildDates();
  const previousDates = isDailyBuild() ? deployedEditionDates() : null;
  const years = [...new Set([...dates, ...(previousDates ?? [])].map((date) => date.slice(0, 4)))].sort();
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
