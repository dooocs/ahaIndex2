import { createHash } from 'node:crypto';

export interface TopicArticle {
  processed_item_id: string;
  snapshot_date: string;
  processed_title: string | null;
  aha_index: number | null;
  tags: string[] | null;
}
export interface Topic {
  slug: string;
  label: string;
  articles: TopicArticle[];
}
export const topicKey = (label: string) => label.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

function slugFor(key: string) {
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) && key.length <= 64 && !key.startsWith('tag-')) return key;
  return 'tag-' + createHash('sha256').update(key).digest('hex').slice(0, 18);
}

/** Older articles need a fresh static link when one of their topics crosses the threshold. */
export function articlesWithChangedTopicLinks(articles: TopicArticle[], topics: Topic[], previous: Set<string>) {
  const current = new Set(topics.map(t => t.slug));
  const changed = new Set([...current, ...previous].filter(slug => current.has(slug) !== previous.has(slug)));
  if (!changed.size) return [];
  return articles.filter(a => a.tags?.some(label => changed.has(slugFor(topicKey(label)))));
}

/** Rows arrive newest first, just like the article route selection. */
export function topicCatalog(rows: TopicArticle[], published = (_row: TopicArticle) => true) {
  const seen = new Set<string>();
  const groups = new Map<string, Topic>();
  const articles: TopicArticle[] = [];
  for (const row of rows) {
    if (!row.processed_item_id || seen.has(row.processed_item_id)) continue;
    seen.add(row.processed_item_id);
    if (!published(row)) continue;
    articles.push(row);
    const used = new Set<string>();
    for (const label of row.tags ?? []) {
      const key = topicKey(label);
      if (!key || used.has(key)) continue;
      used.add(key);
      const group = groups.get(key) ?? { slug: slugFor(key), label: label.trim(), articles: [] };
      group.articles.push(row);
      groups.set(key, group);
    }
  }
  const topics = [...groups.values()].filter(t => t.articles.length >= 8).sort((a, b) =>
    b.articles.length - a.articles.length || a.slug.localeCompare(b.slug));
  for (const topic of topics) {
    topic.articles.sort((a, b) => (b.aha_index ?? 0) - (a.aha_index ?? 0)
      || b.snapshot_date.localeCompare(a.snapshot_date) || a.processed_item_id.localeCompare(b.processed_item_id));
  }
  return { articles, topics, byTag: new Map(topics.map(t => [topicKey(t.label), t])) };
}
