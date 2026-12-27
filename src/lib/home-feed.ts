// Pure helpers for the homepage 24H 动态 sidebar preview and /feed/preview.json.
// Keep free of Vite-only macros so node --experimental-strip-types --test can import directly.
import { beijingTime, FEED_PATH, linkLabel, type FeedPost } from './feed.ts';
import type { FeedProfile } from './feed-authors.ts';

export const HOME_FEED_MIN_ITEMS = 6;
export const HOME_FEED_MAX_ITEMS = 7;
const MAX_PER_AUTHOR_PRIMARY = 2;
const MAX_EXCERPT_CHARS = 180;

export interface HomeFeedItem {
  id: string;
  anchorId: string;
  href: string;
  author: string;
  displayName: string;
  tag: string;
  publishedAt: string;
  timeLabel: string;
  excerpt: string;
  mediaTag: string | null;
  in24h: boolean;
}

export interface HomeFeedPreview {
  v: 1;
  generatedAt: string;
  isLive24h: boolean;
  recentCount: number;
  heading: string;
  kicker: string;
  ctaLabel: string;
  items: HomeFeedItem[];
}

export function feedPostAnchorId(id: string): string {
  return `feed-item-${String(id).replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

export function mediaTagForPost(media: FeedPost['media']): string | null {
  if (!Array.isArray(media) || media.length === 0) return null;
  if (media.some((m) => m.type === 'video')) return '[视频]';
  if (media.some((m) => m.type === 'animated_gif')) return '[GIF]';
  return media.length > 1 ? `[${media.length}图]` : '[图]';
}

const URL_TOKEN = /https?:\/\/[^\s<>)"'，。！？；：、）】》]+/gi;

export function summarizeFeedText(post: Pick<FeedPost, 'text_zh' | 'text_original' | 'media'>): string {
  const raw = (post.text_zh || post.text_original || '').trim();
  const shortened = raw
    .replace(URL_TOKEN, (match) => {
      const cleaned = match.replace(/[.,;:!?'"\]]+$/, '');
      const suffix = match.slice(cleaned.length);
      return `${linkLabel(cleaned)}${suffix}`;
    })
    .replace(/\s+/g, ' ')
    .trim();

  if (!shortened) {
    if (post.media?.some((m) => m.type === 'video')) return '分享了一段视频动态';
    if (post.media?.some((m) => m.type === 'animated_gif')) return '分享了一则动图动态';
    if (post.media?.length) return `分享了 ${post.media.length} 张图片动态`;
    return '发布了新动态';
  }

  const chars = Array.from(shortened);
  return chars.length > MAX_EXCERPT_CHARS ? `${chars.slice(0, MAX_EXCERPT_CHARS).join('')}…` : shortened;
}

/** Deterministic Beijing MM-DD stamp for static HTML/JSON so unchanged DB builds stay byte-identical. */
export function beijingDateStamp(publishedIso: string): string {
  const ts = Date.parse(publishedIso);
  if (!Number.isFinite(ts)) return '';
  return beijingTime(publishedIso).slice(0, 5);
}

export function formatRelativeFeedTime(publishedIso: string, nowMs: number): string {
  const ts = Date.parse(publishedIso);
  if (!Number.isFinite(ts)) return '';
  const diffMs = nowMs - ts;
  if (diffMs < 60_000) return '刚刚';
  if (diffMs < 3_600_000) return `${Math.max(1, Math.floor(diffMs / 60_000))}m`;
  if (diffMs < 24 * 3_600_000) return `${Math.floor(diffMs / 3_600_000)}h`;
  return beijingTime(publishedIso).slice(0, 5);
}

function selectBalancedPosts(pool: FeedPost[], limit: number): FeedPost[] {
  if (pool.length <= limit) return pool;
  const counts = new Map<string, number>();
  const picked: FeedPost[] = [];
  const pickedIds = new Set<string>();

  for (const post of pool) {
    if (picked.length >= limit) break;
    const key = post.author.toLowerCase();
    const seen = counts.get(key) ?? 0;
    if (seen >= MAX_PER_AUTHOR_PRIMARY) continue;
    counts.set(key, seen + 1);
    picked.push(post);
    pickedIds.add(post.id);
  }

  if (picked.length < limit) {
    for (const post of pool) {
      if (picked.length >= limit) break;
      if (pickedIds.has(post.id)) continue;
      picked.push(post);
      pickedIds.add(post.id);
    }
  }

  return picked.sort(
    (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at) || a.id.localeCompare(b.id),
  );
}

export function buildHomeFeedPreview({
  recent,
  earlier,
  profiles,
  now,
  limit = HOME_FEED_MAX_ITEMS,
}: {
  recent: FeedPost[];
  earlier: FeedPost[];
  profiles?: ReadonlyMap<string, Pick<FeedProfile, 'tag' | 'types'>>;
  /** Optional reference clock; when omitted, static output stays deterministic per feed dataset. */
  now?: number;
  limit?: number;
}): HomeFeedPreview {
  const recentIds = new Set(recent.map((p) => p.id));
  const pool =
    recent.length >= HOME_FEED_MIN_ITEMS
      ? recent
      : [...recent, ...earlier.filter((p) => !recentIds.has(p.id))];

  const selected = selectBalancedPosts(pool, limit);
  const isLive24h = recent.length > 0;
  const latestStamp = selected.reduce(
    (max, p) => (p.updated_at > max ? p.updated_at : max),
    selected[0]?.updated_at ?? '1970-01-01T00:00:00.000Z',
  );

  const items: HomeFeedItem[] = selected.map((post) => {
    const handle = post.author.toLowerCase();
    const profile = profiles?.get(handle);
    const rawTag = (post.fitness?.tag || profile?.tag || '').trim();
    const fallbackTag = post.fitness ? post.fitness.platform : `@${post.author}`;
    const tag = !rawTag || rawTag === post.display_name.trim() ? fallbackTag : rawTag;
    const anchorId = feedPostAnchorId(post.id);
    const in24h = recentIds.has(post.id);
    const publishedAt = post.fitness?.published
      ? (post.fitness.published.includes('T') ? post.fitness.published : post.published_at)
      : post.published_at;

    return {
      id: post.id,
      anchorId,
      href: in24h ? `${FEED_PATH}#${anchorId}` : FEED_PATH,
      author: post.author,
      displayName: post.display_name,
      tag,
      publishedAt,
      timeLabel: typeof now === 'number' ? formatRelativeFeedTime(publishedAt, now) : beijingDateStamp(publishedAt),
      excerpt: summarizeFeedText(post),
      mediaTag: mediaTagForPost(post.media),
      in24h,
    };
  });

  return {
    v: 1,
    generatedAt: typeof now === 'number' ? new Date(now).toISOString() : latestStamp,
    isLive24h,
    recentCount: recent.length,
    heading: isLive24h ? '24H 动态' : '近期动态',
    kicker: isLive24h ? '/ LIVE' : '/ FEED',
    ctaLabel: isLive24h ? '查看全部 24h 动态' : '查看全部动态',
    items,
  };
}
