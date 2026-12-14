import { getTopicCatalog } from '../../lib/data';
import { entries } from '../../lib/startups/data';
import { pathOf } from '../../lib/startups/model';
export async function GET() {
  const { articles, topics } = await getTopicCatalog();
  const rows = [
    ...topics.map(t => ({ title: t.label, section: '专题', url: '/topics/' + t.slug })),
    ...entries.map(p => ({ title: p.name, section: '创业案例', url: pathOf(p), tags: [p.category, ...p.founders] })),
    ...articles.filter(a => a.processed_title).map(a => ({ title: a.processed_title, section: '日报文章',
      url: '/article/' + a.processed_item_id, tags: a.tags ?? [] })),
  ];
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
