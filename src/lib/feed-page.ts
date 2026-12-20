// Both the initial page and its lazy fragments use the same memoized build snapshot.
import { createHash } from 'node:crypto';
import { getFeedOverview, getFeedProfiles } from './data';
import { getPeople } from './people-data';
import { PEOPLE_PATH } from './people';
import { rankFeedAuthors, type FeedPost } from './feed.ts';

export async function getFeedPage() {
  const [{ recent, earlier }, { people, grids }, tags] = await Promise.all([
    getFeedOverview(), getPeople(), getFeedProfiles(),
  ]);
  const personHref = new Map([
    ...people.filter(x => x.x_handle).map(x => [x.x_handle!.toLowerCase(), `${PEOPLE_PATH}/${x.slug}`] as const),
    ...grids.filter(g => g.xHandle).map(g => [g.xHandle!.toLowerCase(), `${PEOPLE_PATH}/${g.slug}`] as const),
  ]);
  const profiles = new Map(tags);
  for (const post of [...recent, ...earlier].reverse()) {
    if (post.fitness && !profiles.has(post.author.toLowerCase())) profiles.set(post.author.toLowerCase(), { tag: post.fitness.tag, types: ['fitness'] });
  }
  const card = (post: FeedPost) => {
    const handle = post.author.toLowerCase();
    const profile = profiles.get(handle);
    return {
      post,
      href: personHref.get(handle) ?? null,
      nickname: post.fitness?.tag || profile?.tag || null,
      followers: profile?.followers ?? null,
    };
  };
  const current = rankFeedAuthors(recent);
  const active = new Set(current.map(a => a.handle.toLowerCase()));
  const historical = rankFeedAuthors(earlier).filter(a => !active.has(a.handle.toLowerCase()));
  const authors = [...current, ...historical].map(author => {
    const handle = author.handle.toLowerCase();
    const profile = profiles.get(handle);
    return {
      ...author, handle, posts: active.has(handle) ? author.posts : 0,
      tag: profile?.tag || `@${author.handle}`, types: profile?.types ?? [],
      followers: profile?.followers ?? null,
    };
  });

  // Content-addressed fragments keep a cached /feed in sync across hourly deploys.
  const chunks = [];
  const chunkSize = 50;
  for (let i = 0; i < earlier.length; i += chunkSize) {
    const cards = earlier.slice(i, i + chunkSize).map(card);
    const key = createHash('sha256').update(JSON.stringify(cards)).digest('hex').slice(0, 20);
    chunks.push({ key, cards });
  }
  return { posts: recent.map(card), authors, chunks };
}
