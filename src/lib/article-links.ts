import { SITE_URL } from './sitemap.ts';

// Enrichment may outlive an article. Only look up the publication list when
// we actually encounter an internal article URL, including in daily builds.
export async function publishedLinks<T extends { url?: string }>(
  links: T[] | undefined,
  loadIds: () => Promise<ReadonlySet<string>>,
): Promise<T[]> {
  if (!Array.isArray(links)) return [];
  const kept: T[] = [];
  let ids: ReadonlySet<string> | undefined;
  for (const link of links) {
    if (!link?.url) continue;
    let url: URL;
    try {
      url = new URL(link.url, SITE_URL);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    if (url.hostname === 'www.amazingindex.com' || url.hostname === 'amazingindex.com') {
      const match = /^\/article\/([\w-]+)(?:\/index\.html|\/)?$/.exec(url.pathname);
      if (match) {
        ids ??= await loadIds();
        if (!ids.has(match[1])) continue;
      }
    }
    kept.push(link);
  }
  return kept;
}
