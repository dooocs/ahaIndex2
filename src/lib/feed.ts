// Octopus publishes original posts to proc_feed_posts. The public feed uses
// their publication times. People pages also read the last batch of updates.
//
// text_zh === '' means no translation is needed (already Chinese, or only
// links/media): the page shows the original. Otherwise the page shows the
// translation, and the original in a dialog (查看原文).
import type { SupabaseClient } from '@supabase/supabase-js';
import { isBlockedFeedPost } from './feed-blocklist.ts';

export const FEED_WINDOW_HOURS = 24;
export const FEED_WINDOW_MS = FEED_WINDOW_HOURS * 3_600_000;
export const FEED_PATH = '/feed';
const MAX_POSTS = 500;
const MEDIA_ORIGIN = 'https://www.amazingindex.com/';

export interface FeedMedia {
  alt?: string;
  type: string; // photo | video | animated_gif
  /** The photo, or a video's / GIF's cover image (its poster). */
  url: string;
  width: number | null;
  height: number | null;
  /** Videos and GIFs: the mp4 on the site's OSS; null when it was not archived. */
  video_url: string | null;
  /** The video was over Octopus's size cap: only the cover exists. */
  video_too_large: boolean;
  duration_ms: number | null;
}

export interface FeedPost {
  id: string;
  author: string;
  display_name: string;
  avatar_url: string | null;
  published_at: string;
  updated_at: string;
  url: string;
  text_original: string;
  text_zh: string;
  media: FeedMedia[];
  fitness?: { platform: string; account: string; tag: string; published: string };
}

export interface FeedAuthor {
  handle: string;
  display_name: string;
  avatar_url: string | null;
  latest_at: string;
  posts: FeedPost[];
}

const COLUMNS = 'id,author,display_name,avatar_url,published_at,updated_at,url,text_original,text_zh,media,prompt_version';
// Earlier fitness rows had no language decision, and some contained an editorial caption.
const FITNESS_TRANSLATION_VERSION = 3;
type ProfileTags = ReadonlyMap<string, { tag: string; visible?: boolean; displayName?: string }>;

/**
 * People pages use the latest batch of updates, including during collection pauses.
 */
export async function getFeedPosts(db: SupabaseClient, profiles?: ProfileTags): Promise<FeedPost[]> {
  const newest = await db.from('proc_feed_posts').select('updated_at').order('updated_at', { ascending: false }).limit(1);
  if (newest.error) throw new Error(`Failed to read proc_feed_posts: ${newest.error.message}`);
  const end = newest.data?.[0]?.updated_at;
  if (!end) return [];
  const since = new Date(new Date(end).getTime() - FEED_WINDOW_MS).toISOString();
  const { data, error } = await db
    .from('proc_feed_posts')
    .select(COLUMNS)
    .gte('updated_at', since)
    .order('updated_at', { ascending: false })
    .limit(MAX_POSTS);
  if (error) throw new Error(`Failed to read proc_feed_posts: ${error.message}`);
  return normalizeFeedRows(data ?? [], profiles);
}

/** Keep the 24-hour cut exact and give older rows their own budget, even on busy days. */
export async function getOverviewPosts(db: SupabaseClient, now = Date.now(), profiles?: ProfileTags) {
  const cutoff = new Date(now - FEED_WINDOW_MS).toISOString();
  const query = () => db.from('proc_feed_posts').select(COLUMNS)
    .order('published_at', { ascending: false })
    .order('id', { ascending: true })
    .limit(MAX_POSTS);
  const [current, history] = await Promise.all([
    query().gt('published_at', cutoff).lte('published_at', new Date(now).toISOString()),
    query().lte('published_at', cutoff),
  ]);
  const error = current.error ?? history.error;
  if (error) throw new Error(`Failed to read proc_feed_posts: ${error.message}`);

  // Apply the blocklist and deduplicate fitness permalinks across the boundary.
  const rows = current.data ?? [];
  const recentIds = new Set(rows.map(row => String(row.id)));
  const posts = normalizeFeedRows([...rows, ...(history.data ?? [])], profiles);
  return {
    recent: posts.filter(p => recentIds.has(p.id)),
    earlier: posts.filter(p => !recentIds.has(p.id)),
  };
}

function isFitnessRow(id: string): boolean {
  return id.startsWith('fitness:') || id.startsWith('fitness-post:');
}

function normalizeFeedRows(rows: Record<string, any>[], profiles?: ProfileTags): FeedPost[] {
  const posts = new Map<string, FeedPost | null>();
  for (const row of rows) {
    const post = normalizePost(row);
    if (isFitnessRow(post.id) && !post.fitness) continue;
    const identity = post.fitness ? post.url : post.id;
    // A second copy of a blocked original must not restore its card or author count.
    const profile = profiles?.get(post.author.toLowerCase());
    if (profile?.displayName) post.display_name = profile.displayName;
    if (post.fitness && profile?.tag) post.fitness.tag = profile.tag;
    if (profile?.visible === false || isBlockedFeedPost(post, profile?.tag)) posts.set(identity, null);
    else if (!posts.has(identity)) posts.set(identity, post);
  }
  return [...posts.values()].filter(post => post !== null);
}

function int(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

const onSite = (value: unknown): value is string => typeof value === 'string' && value.startsWith(MEDIA_ORIGIN);

/** Only media archived to the site's own OSS is shown: X's CDN is not reachable for every reader, and never linked. */
function normalizeMedia(value: unknown): FeedMedia[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object')
    .filter((m) => onSite(m.url))
    .map((m) => ({
      ...(typeof m.alt === 'string' && m.alt ? { alt: m.alt } : {}),
      type: String(m.type || 'photo'),
      url: String(m.url),
      width: int(m.width),
      height: int(m.height),
      video_url: onSite(m.video_url) ? m.video_url : null,
      video_too_large: m.video_too_large === true,
      duration_ms: int(m.duration_ms),
    }));
}

/** True for links to X itself (x.com, twitter.com, t.co): shown as text, never linked. */
export function isXUrl(url: string): boolean {
  return /^https?:\/\/((www|mobile)\.)?(x\.com|twitter\.com|t\.co)(\/|$|[?#])/i.test(url);
}

/** "1:05" for 65 000 ms; '' when unknown. */
export function durationLabel(ms: number | null): string {
  if (!ms) return '';
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Compact Chinese follower count: "2.4亿粉", "455万粉", "44.2万粉", "4,713粉"; '' when unknown. */
export function formatFollowers(count: number | null | undefined): string {
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return '';
  const n = Math.round(count);
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿粉`;
  if (n >= 1_000_000) return `${Math.round(n / 10_000)}万粉`;
  if (n >= 10_000) return `${(n / 10_000).toFixed(1).replace(/\.0$/, '')}万粉`;
  return `${n.toLocaleString('en-US')}粉`;
}

// For sources with account-scoped permalinks, capture the author in the first group.
const FITNESS_SOURCES = [
  { platform: 'instagram', label: 'Instagram', format: 'author_original', url: /^https:\/\/www\.instagram\.com\/([\w.]+)\/p\/[\w-]+\/$/ },
  { platform: 'ameba', label: 'Ameba', format: 'author_title', url: /^https:\/\/ameblo\.jp\/([\w-]+)\/entry-\d+\.html$/ },
  { platform: 'naver', label: 'Naver', format: 'author_title', url: /^https:\/\/blog\.naver\.com\/([\w-]+)\/\d+$/ },
];

export function normalizePost(row: Record<string, any>): FeedPost {
  const author = String(row.author ?? '');
  const avatar = onSite(row.avatar_url) ? row.avatar_url : null;
  const meta = Array.isArray(row.media) ? row.media[0] : null;
  let fitness: FeedPost['fitness'];
  if (isFitnessRow(String(row.id)) && Number(row.prompt_version) >= FITNESS_TRANSLATION_VERSION
      && typeof meta?.account === 'string' && typeof meta.tag === 'string'
      && typeof meta.published === 'string' && /^\d{4}-\d{2}-\d{2}/.test(meta.published)) {
    const source = FITNESS_SOURCES.find(s => s.platform === meta.platform && s.format === meta.body_format);
    const match = source?.url.exec(row.url);
    if (source && match && (match[1] === undefined || match[1] === meta.account)) {
      fitness = { platform: source.label, account: meta.account, tag: meta.tag, published: meta.published };
    }
  }
  return {
    id: String(row.id),
    author,
    display_name: String(row.display_name || author),
    avatar_url: avatar,
    published_at: String(row.published_at),
    updated_at: String(row.updated_at),
    url: String(row.url),
    text_original: fitness ? String(row.text_original ?? '') : String(row.text_original ?? '').trim(),
    text_zh: String(row.text_zh ?? '').trim(),
    media: normalizeMedia(row.media),
    ...(fitness ? { fitness } : {}),
  };
}

const time = (iso: string) => new Date(iso).getTime();

/**
 * One card per author (handles compared case-insensitively), cards ordered by
 * each author's newest post, posts newest first. Name and avatar come from
 * the author's newest post.
 */
export function groupByAuthor(posts: FeedPost[]): FeedAuthor[] {
  const groups = new Map<string, FeedPost[]>();
  for (const post of posts) {
    const key = post.author.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(post);
  }
  const authors: FeedAuthor[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => time(b.updated_at) - time(a.updated_at) || b.id.localeCompare(a.id));
    const newest = list[0];
    authors.push({
      handle: newest.author,
      display_name: newest.display_name,
      avatar_url: list.find((p) => p.avatar_url)?.avatar_url ?? null,
      latest_at: newest.updated_at,
      posts: list,
    });
  }
  return authors.sort((a, b) => time(b.latest_at) - time(a.latest_at) || a.handle.localeCompare(b.handle));
}

/** Most posts first, then most recent send time, then handle. */
export function rankFeedAuthors(posts: FeedPost[]) {
  return groupByAuthor(posts)
    .map((a) => ({
      handle: a.handle,
      display_name: a.display_name,
      avatar_url: a.avatar_url,
      posts: a.posts.length,
      latest_at: a.posts.reduce((m, p) => (time(p.published_at) > time(m) ? p.published_at : m), a.posts[0].published_at),
    }))
    .sort((a, b) => b.posts - a.posts || time(b.latest_at) - time(a.latest_at) || a.handle.localeCompare(b.handle));
}

const BEIJING = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "10-17 14:24", Beijing time. */
export function beijingTime(iso: string): string {
  const parts = Object.fromEntries(BEIJING.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A long URL shortened for display: no scheme or www, at most 36 characters. */
export function linkLabel(url: string): string {
  const bare = url.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
  return bare.length > 36 ? `${bare.slice(0, 35)}…` : bare;
}

// URLs are ASCII only, so a Chinese full stop or bracket right after a link
// ends it. Trailing punctuation that is almost never part of a URL is cut off.
// Bare domains with common web TLDs (e.g. mole.fit, podcharts.fm) are also linked,
// while email addresses, file names (.js/.ts/.py/.md) and X domains are excluded.
const BARE_WEB_TLDS = 'com|org|net|edu|gov|io|ai|app|dev|co|me|fm|fit|fun|gg|xyz|tech|tools|cloud|run|page|site|online|store|design|studio|so|tv|cc|cn|hk|jp|uk|de|fr';
const TOKEN = new RegExp(
  '(https?:\\/\\/[A-Za-z0-9\\-._~:/?#[\\]@!$&\'()*+,;=%]+)' +
  '|((?<![A-Za-z0-9_])@[A-Za-z0-9_]{1,15})' +
  `|((?<![A-Za-z0-9_@./:-])(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+(?:${BARE_WEB_TLDS})(?:\\/[A-Za-z0-9\\-._~:/?#[\\]!$&'()*+,;=%]*)?(?![A-Za-z0-9_@-]|\\.[A-Za-z0-9]))`,
  'g',
);
const TRAILING = /[.,;:!?'"\]]$/;
const count = (s: string, ch: string) => s.split(ch).length - 1;

/** Splits trailing punctuation off a URL; a ")" stays when it closes a "(" inside the URL (…/Foo_(bar)). */
function trimUrl(url: string): [string, string] {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    if (TRAILING.test(ch)) end--;
    else if (ch === ')' && count(url.slice(0, end), ')') > count(url.slice(0, end), '(')) end--;
    else break;
  }
  return [url.slice(0, end), url.slice(end)];
}

function linkifyLine(line: string): string {
  let out = '';
  let last = 0;
  for (const match of line.matchAll(TOKEN)) {
    let token = match[0];
    let tail = '';
    if (match[1] || match[3]) [token, tail] = trimUrl(token);
    const fullUrl = match[3] ? `https://${token}` : token;
    out += esc(line.slice(last, match.index));
    if ((match[1] || match[3]) && isXUrl(fullUrl)) {
      out += `<span class="feed-xlink">${esc(linkLabel(fullUrl))}</span>${esc(tail)}`;
    } else if (match[1] || match[3]) {
      out += `<a href="${esc(fullUrl)}" target="_blank" rel="noopener nofollow ugc">${esc(linkLabel(fullUrl))}</a>${esc(tail)}`;
    } else {
      out += `<span class="feed-mention">${esc(token)}</span>`;
    }
    last = match.index! + match[0].length;
  }
  return out + esc(line.slice(last));
}

/**
 * Post text as HTML: escaped, links linked (except links to X itself, kept as
 * text), @mentions as text, blank lines as paragraphs, single newlines kept.
 */
export function renderPostText(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .filter((para) => para.trim())
    .map((para) => `<p>${para.split('\n').map(linkifyLine).join('<br>')}</p>`)
    .join('');
}
