import { getTopicCatalog } from '../lib/data';
import { SITE_URL, renderUrlset } from '../lib/sitemap';
export async function GET() {
  const { topics } = await getTopicCatalog();
  return new Response(renderUrlset([
    { url: SITE_URL + '/topics' },
    ...topics.map(topic => ({ url: SITE_URL + '/topics/' + topic.slug,
      lastmod: topic.articles.reduce((date, a) => a.snapshot_date > date ? a.snapshot_date : date, '') })),
  ]), { headers: { 'Content-Type': 'application/xml' } });
}
