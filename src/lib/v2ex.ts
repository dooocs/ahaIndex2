import type { ProcessedItem } from './types.ts';

export interface V2exReplyHighlight {
  author: string;
  point: string;
}

export interface V2exResource {
  name: string;
  url: string;
  note: string;
}

export interface V2exRawComment {
  author: string;
  thanked: number;
  text: string;
}

export interface V2exViewModel {
  originalTitle: string;
  author: string;
  node: string;
  replyCount: number;
  postSummaryParagraphs: string[];
  postHighlights: string[];
  postContentParagraphs: string[];
  subtles: string[];
  discussionSummaryParagraphs: string[];
  replyHighlights: V2exReplyHighlight[];
  sentiment: 'positive' | 'mixed' | 'negative' | null;
  coreDebate: string;
  keyResources: V2exResource[];
  topCommentsRaw: V2exRawComment[];
}

const TRIVIAL_REPLY_RE =
  /^(?:\d+|分母(?:\s*[+＋]\s*1|一下|打卡)?|参与(?:一下)?|支持(?:一下|一个)?|顶(?:一下)?|mark|收藏|占楼|前排|插眼|蹲一个?|观望|哈哈+|笑死|不错(?:不错)?|厉害|牛逼?|感谢分享|谢谢分享|来晚了|@\s*[\w-]+\s*(?:对|是的|感谢|谢谢|收到|好的|ok|1)\b)[！!。.~～😂🐶🤓👍\s]*$/i;

function parseRecord(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' ? (value as Record<string, any>) : {};
}

function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function toParagraphs(value: unknown): string[] {
  const text = cleanText(value);
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => cleanText(entry))
    .filter(Boolean);
}

export function isV2exUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'v2ex.com' || host.endsWith('.v2ex.com');
  } catch {
    return /v2ex\.com/i.test(value);
  }
}

export function isV2exItem(item: {
  source_name?: string | null;
  content_type?: string | null;
  original_url?: string | null;
  url?: string | null;
  extra?: unknown;
}): boolean {
  const source = (item.source_name ?? '').trim().toLowerCase();
  const contentType = (item.content_type ?? '').trim().toLowerCase();
  if (source === 'v2ex' || contentType === 'v2ex_hot') return true;
  if (isV2exUrl(item.original_url) || isV2exUrl(item.url)) return true;
  const extra = parseRecord(item.extra);
  if (String(extra.octopus?.sub_source_type ?? '').toLowerCase() === 'v2ex') return true;
  if (extra.enrichment && typeof extra.enrichment === 'object' && extra.enrichment.v2ex_digest) return true;
  return false;
}

function isTrivialReply(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (TRIVIAL_REPLY_RE.test(trimmed)) return true;
  const withoutMentions = trimmed.replace(/@\s*[\w-]+(?:\s*#\d+)?/g, '').trim();
  if (withoutMentions.length <= 4 && !/https?:\/\/|\d{2,}/.test(withoutMentions)) return true;
  return false;
}

function normalizeRawComments(raw: unknown, maxItems = 6): V2exRawComment[] {
  if (!Array.isArray(raw)) return [];
  const parsed: V2exRawComment[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const text = cleanText((entry as Record<string, unknown>).text);
    if (!text) continue;
    const author = cleanText((entry as Record<string, unknown>).author).replace(/^@/, '') || '匿名';
    const thanked = Number((entry as Record<string, unknown>).thanked ?? (entry as Record<string, unknown>).points ?? 0) || 0;
    parsed.push({ author, thanked, text });
  }
  const substantive = parsed.filter((c) => !isTrivialReply(c.text));
  const pool = substantive.length > 0 ? substantive : parsed;
  return pool.slice(0, maxItems);
}

function normalizeReplyHighlights(raw: unknown): V2exReplyHighlight[] {
  if (!Array.isArray(raw)) return [];
  const out: V2exReplyHighlight[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const point = cleanText((entry as Record<string, unknown>).point);
    if (!point) continue;
    const author = cleanText((entry as Record<string, unknown>).author).replace(/^@/, '');
    out.push({ author, point });
  }
  return out;
}

function normalizeResources(raw: unknown): V2exResource[] {
  if (!Array.isArray(raw)) return [];
  const out: V2exResource[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const name = cleanText((entry as Record<string, unknown>).name);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let url = cleanText((entry as Record<string, unknown>).url);
    if (url) {
      try {
        const parsed = new URL(url);
        if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isV2exUrl(url)) {
          url = '';
        }
      } catch {
        url = '';
      }
    }
    const note = cleanText((entry as Record<string, unknown>).note);
    out.push({ name, url, note });
  }
  return out;
}

export function buildV2exViewModel(item: ProcessedItem): V2exViewModel | null {
  if (!isV2exItem(item)) return null;

  const extra = parseRecord(item.extra);
  const rawMetrics = parseRecord(item.raw_metrics);
  const enrichment = parseRecord(extra.enrichment);
  const digest = parseRecord(enrichment.v2ex_digest);

  const originalTitle = cleanText(digest.original_title || extra.original_title || item.title);
  const author = cleanText(digest.author || item.author).replace(/^@/, '');
  const node = cleanText(digest.node || extra.node);
  const rawComments = Array.isArray(digest.top_comments_raw) && digest.top_comments_raw.length > 0
    ? digest.top_comments_raw
    : extra.top_comments;
  const topCommentsRaw = normalizeRawComments(rawComments, 6);
  const replyCount = Number(digest.reply_count ?? rawMetrics.replies ?? (Array.isArray(extra.top_comments) ? extra.top_comments.length : 0)) || 0;

  const postSummaryParagraphs = toParagraphs(digest.post_summary);
  const postHighlights = toStringList(digest.post_highlights);
  const postContentParagraphs = toParagraphs(digest.post_content || extra.post_content);
  const subtles = toStringList(digest.subtles?.length ? digest.subtles : extra.subtles);
  const discussionSummaryParagraphs = toParagraphs(digest.discussion_summary);
  const replyHighlights = normalizeReplyHighlights(digest.reply_highlights);
  const rawSentiment = digest.sentiment;
  const sentiment = rawSentiment === 'positive' || rawSentiment === 'mixed' || rawSentiment === 'negative'
    ? rawSentiment
    : null;
  const coreDebate = cleanText(digest.core_debate);
  const keyResources = normalizeResources(digest.key_resources);

  const hasAnyContent = Boolean(
    originalTitle ||
    postSummaryParagraphs.length ||
    postHighlights.length ||
    postContentParagraphs.length ||
    subtles.length ||
    discussionSummaryParagraphs.length ||
    replyHighlights.length ||
    topCommentsRaw.length ||
    keyResources.length,
  );
  if (!hasAnyContent) return null;

  return {
    originalTitle,
    author,
    node,
    replyCount,
    postSummaryParagraphs,
    postHighlights,
    postContentParagraphs,
    subtles,
    discussionSummaryParagraphs,
    replyHighlights,
    sentiment,
    coreDebate,
    keyResources,
    topCommentsRaw,
  };
}
