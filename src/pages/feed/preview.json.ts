import type { APIRoute } from 'astro';
import { isBlogBuild } from '../../lib/build-scope';
import { getFeedOverview, getFeedProfiles } from '../../lib/data';
import { buildHomeFeedPreview } from '../../lib/home-feed';

export const GET: APIRoute = async () => {
  if (isBlogBuild()) {
    return new Response(
      JSON.stringify({
        v: 1,
        generatedAt: '1970-01-01T00:00:00.000Z',
        isLive24h: false,
        recentCount: 0,
        heading: '近期动态',
        kicker: '/ FEED',
        ctaLabel: '查看全部动态',
        items: [],
      }),
      { headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    );
  }

  const [overview, profiles] = await Promise.all([getFeedOverview(), getFeedProfiles()]);
  const preview = buildHomeFeedPreview({
    recent: overview.recent,
    earlier: overview.earlier,
    profiles,
  });

  return new Response(JSON.stringify(preview), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
