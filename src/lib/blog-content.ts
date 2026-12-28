import { isValidBlogSlugSegment, stripBlogSlugYear } from './blog-slug.ts';

export const BLOG_MEDIA_BUCKET = 'blog-media';
export const BLOG_IMAGE_LIMIT = 10 * 1024 * 1024;
export const BLOG_VIDEO_LIMIT = 50 * 1024 * 1024;
export const BLOG_MEDIA_LIMIT = 32;
export const BLOG_DIAGRAM_LIMIT = 12;
export const BLOG_BOOKMARK_LIMIT = 200;
export const BLOG_DIAGRAM_DATA_LIMIT = 200 * 1024;
export const BLOG_DIAGRAM_SVG_LIMIT = 200 * 1024;
export const BLOG_REQUEST_LIMIT = 512 * 1024;
export const blogId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const blogMediaTypes = {
  jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
} as const;

export function blogMediaType(id: string) {
  const [uuid, extension, extra] = id.split('.');
  return extra === undefined && blogId.test(uuid) && Object.hasOwn(blogMediaTypes, extension)
    ? blogMediaTypes[extension as keyof typeof blogMediaTypes] : null;
}

export function blogMediaSize(type: string) {
  return type.startsWith('video/') ? BLOG_VIDEO_LIMIT : BLOG_IMAGE_LIMIT;
}

type BlogMark = { type: string; attrs?: { href: string; sponsored?: boolean } };
export type BlogBookmarkAttrs = {
  url: string;
  title: string;
  description: string;
  tip: string;
  tags: string;
  addedAt: string;
  status: 'active' | 'archived';
  sponsored?: boolean;
};
export type BlogCopyTableRow = {
  label: string;
  sub?: string;
  value: string;
  tip?: string;
};
export type BlogNode = {
  type: string;
  attrs?: Record<string, string | number | boolean>;
  text?: string;
  marks?: BlogMark[];
  content?: BlogNode[];
};
export type BlogVersion = { title: string; summary: string; tags: string[]; doc: BlogNode; slug?: string };
const nodes = new Set(['doc', 'paragraph', 'heading', 'blockquote', 'codeBlock',
  'bulletList', 'orderedList', 'listItem', 'horizontalRule', 'hardBreak', 'text',
  'blogMedia', 'blogImage', 'blogDiagram', 'blogBookmark', 'blogCopyTable', 'blogTable']);
const inlineMarks = new Set(['bold', 'italic', 'strike', 'code', 'underline', 'accent']);
const diagramEngines = new Set(['excalidraw']);
const bookmarkStatuses = new Set(['active', 'archived']);
const unsafeSvgPattern =
  /<\s*(script|foreignobject|iframe|object|embed|applet|meta|link|base)\b|\bon[a-z]+\s*=|(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/i;

export function isSafeBlogSvg(svg: string): boolean {
  const trimmed = svg.trim();
  if (!trimmed) return true;
  return /^<svg\b[\s\S]*<\/svg>$/i.test(trimmed) && !unsafeSvgPattern.test(trimmed);
}

export function isValidDiagramData(engine: string, data: string): boolean {
  const trimmed = data.trim();
  if (!trimmed) return true;
  if (engine === 'excalidraw') {
    try {
      const parsed = JSON.parse(trimmed);
      return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.elements));
    } catch {
      return false;
    }
  }
  return true;
}

export function normalizeBookmarkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/:?#].*)?$/i.test(trimmed)
      ? 'https://' + trimmed
      : null;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function bookmarkHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

export function normalizeBookmarkTags(raw: string): string {
  const items = [...new Set(
    raw.split(/[,，、|]/).map((item) => item.trim().slice(0, 20)).filter(Boolean),
  )].slice(0, 8);
  return items.join(', ').slice(0, 120);
}

export function parseBookmarkBatch(
  input: string,
  defaults: { addedAt?: string; tags?: string } = {},
): { items: BlogBookmarkAttrs[]; skipped: string[] } {
  const defaultAddedAt = (defaults.addedAt ?? '').trim().slice(0, 24);
  const defaultTags = normalizeBookmarkTags(defaults.tags ?? '');
  const normalizedInput = input
    .replace(/\r\n?/g, '\n')
    // Split inline numbered sequences such as "1. a.com — foo 2. b.com — bar"
    .replace(/(?!^)(?<!\n)(?=\b\d{1,3}\.\s+(?:\[|https?:\/\/|[a-z0-9-]+\.[a-z]{2,}))/gi, '\n');

  const items: BlogBookmarkAttrs[] = [];
  const skipped: string[] = [];

  for (const rawLine of normalizedInput.split('\n')) {
    const line = rawLine.trim().replace(/^(?:[-*•]|\d{1,3}[.)、])\s+/, '').trim();
    if (!line) continue;

    let title = '';
    let urlCandidate = '';
    let rest = '';

    const mdLink = line.match(/^\[([^\]]+)\]\(([^)\s]+)\)\s*(.*)$/);
    if (mdLink) {
      title = mdLink[1].trim();
      urlCandidate = mdLink[2].trim();
      rest = mdLink[3].trim();
    } else {
      const bare = line.match(/^((?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s—–|]*)?)\s*(.*)$/i);
      if (bare) {
        urlCandidate = bare[1].trim().replace(/[.,;，。；]+$/, '');
        rest = bare[2].trim();
      }
    }

    const url = normalizeBookmarkUrl(urlCandidate);
    if (!url) {
      skipped.push(line);
      continue;
    }

    rest = rest.replace(/^(?:[—–\-:：|]+)\s*/, '').trim();
    let description = rest;
    let tip = '';
    let tags = defaultTags;

    if (rest.includes('|')) {
      const parts = rest.split('|').map((part) => part.trim());
      description = parts[0] ?? '';
      tip = parts[1] ?? '';
      if (parts[2]) {
        tags = normalizeBookmarkTags([defaultTags, parts[2]].filter(Boolean).join(','));
      }
    }

    const host = bookmarkHost(url);
    const cleanedTitle = title && title.replace(/^https?:\/\//i, '').replace(/\/$/, '') !== host
      ? title.slice(0, 120)
      : (title || host).slice(0, 120);

    items.push({
      url,
      title: cleanedTitle,
      description: description.slice(0, 300),
      tip: tip.slice(0, 300),
      tags,
      addedAt: defaultAddedAt,
      status: 'active',
    });
  }

  return { items, skipped };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_request');
  return value as Record<string, unknown>;
}

function string(value: unknown, limit: number) {
  if (typeof value !== 'string' || value.length > limit) throw new Error('invalid_request');
  return value;
}

function cleanMark(value: unknown): BlogMark {
  const mark = object(value);
  const type = string(mark.type, 20);
  if (inlineMarks.has(type)) return { type };
  if (type !== 'link') throw new Error('invalid_request');
  const linkAttrs = object(mark.attrs);
  const href = string(linkAttrs.href, 2048);
  if (!['https:', 'http:', 'mailto:'].includes(new URL(href, 'https://www.amazingindex.com').protocol)) {
    throw new Error('invalid_request');
  }
  const attrs: { href: string; sponsored?: boolean } = { href };
  if (linkAttrs.sponsored === true) attrs.sponsored = true;
  return { type, attrs };
}

export function normalizeBlogVersion(value: unknown, publish: boolean): BlogVersion {
  const source = object(value);
  const title = string(source.title, 160).trim();
  const summary = string(source.summary, 500).trim();
  if (publish && !title) throw new Error('invalid_request');
  if (!Array.isArray(source.tags) || source.tags.length > 12) throw new Error('invalid_request');
  const tags = [...new Set(source.tags.map(tag => string(tag, 24).trim()).filter(Boolean))];

  let count = 0;
  function cleanNode(value: unknown, depth: number): BlogNode {
    if (++count > 10000 || depth > 32) throw new Error('invalid_request');
    const input = object(value);
    const type = string(input.type, 20);
    if (!nodes.has(type) || (type === 'doc') !== (depth === 0)) throw new Error('invalid_request');
    const node: BlogNode = { type };
    if (type === 'text') {
      node.text = string(input.text, BLOG_REQUEST_LIMIT);
      if (Array.isArray(input.marks)) node.marks = input.marks.map(cleanMark);
      return node;
    }
    if (type === 'blogMedia') {
      const data = object(input.attrs);
      const mediaId = string(data.mediaId, 42);
      if (!blogMediaType(mediaId) || typeof data.width !== 'number' || !Number.isFinite(data.width)) {
        throw new Error('invalid_request');
      }
      node.attrs = { mediaId, width: Math.round(Math.min(100, Math.max(20, data.width))), alt: string(data.alt ?? '', 255) };
      return node;
    }
    if (type === 'blogImage') {
      const data = object(input.attrs);
      const src = string(data.src ?? '', 255).trim();
      if (!/^\/blog\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp|gif|avif)$/i.test(src) || src.includes('..')) {
        throw new Error('invalid_request');
      }
      const rawWidth = data.width === undefined ? 100 : data.width;
      if (typeof rawWidth !== 'number' || !Number.isFinite(rawWidth)) {
        throw new Error('invalid_request');
      }
      const alt = string(data.alt ?? '', 255).trim();
      const caption = string(data.caption ?? '', 255).trim();
      node.attrs = {
        src,
        width: Math.round(Math.min(100, Math.max(20, rawWidth))),
        alt,
        ...(caption ? { caption } : {}),
      };
      return node;
    }
    if (type === 'blogDiagram') {
      const attrs = object(input.attrs);
      const engine = string(attrs.engine ?? 'excalidraw', 32).trim();
      const data = string(attrs.data ?? '', BLOG_DIAGRAM_DATA_LIMIT);
      const svg = string(attrs.svg ?? '', BLOG_DIAGRAM_SVG_LIMIT);
      const caption = string(attrs.caption ?? '', 255);
      const rawWidth = attrs.width === undefined ? 100 : attrs.width;
      if (!diagramEngines.has(engine) || typeof rawWidth !== 'number' || !Number.isFinite(rawWidth)
        || !isValidDiagramData(engine, data) || !isSafeBlogSvg(svg)) {
        throw new Error('invalid_request');
      }
      node.attrs = {
        engine,
        data,
        svg,
        width: Math.round(Math.min(100, Math.max(20, rawWidth))),
        caption,
      };
      return node;
    }
    if (type === 'blogBookmark') {
      const attrs = object(input.attrs);
      const rawUrl = string(attrs.url ?? '', 2048);
      const url = normalizeBookmarkUrl(rawUrl);
      if (!url) throw new Error('invalid_request');
      const bookmarkTitle = string(attrs.title ?? '', 120).trim();
      const description = string(attrs.description ?? '', 300).trim();
      const tip = string(attrs.tip ?? '', 300).trim();
      const bookmarkTags = normalizeBookmarkTags(string(attrs.tags ?? '', 120));
      const addedAt = string(attrs.addedAt ?? '', 24).trim();
      const status = string(attrs.status ?? 'active', 16).trim();
      if (!bookmarkStatuses.has(status)) throw new Error('invalid_request');
      node.attrs = {
        url,
        title: bookmarkTitle || bookmarkHost(url),
        description,
        tip,
        tags: bookmarkTags,
        addedAt,
        status,
        ...(attrs.sponsored === true ? { sponsored: true } : {}),
      };
      return node;
    }
    if (type === 'blogTable') {
      const attrs = object(input.attrs);
      const caption = string(attrs.caption ?? '', 160).trim();
      const rawHeaders = string(attrs.headers ?? '[]', 4096);
      const rawRows = string(attrs.rows ?? '[]', 32768);
      let parsedHeaders: unknown;
      let parsedRows: unknown;
      try {
        parsedHeaders = JSON.parse(rawHeaders);
        parsedRows = JSON.parse(rawRows);
      } catch {
        throw new Error('invalid_request');
      }
      if (!Array.isArray(parsedHeaders) || parsedHeaders.length < 2 || parsedHeaders.length > 6) {
        throw new Error('invalid_request');
      }
      const cleanHeaders = parsedHeaders.map((item) => string(item ?? '', 80).trim());
      if (cleanHeaders.some((header) => !header)) throw new Error('invalid_request');
      if (!Array.isArray(parsedRows) || parsedRows.length < 1 || parsedRows.length > 30) {
        throw new Error('invalid_request');
      }
      const cleanRows = parsedRows.map((row) => {
        if (!Array.isArray(row) || row.length !== cleanHeaders.length) {
          throw new Error('invalid_request');
        }
        return row.map((cell) => string(cell ?? '', 400).trim());
      });
      node.attrs = {
        ...(caption ? { caption } : {}),
        headers: JSON.stringify(cleanHeaders),
        rows: JSON.stringify(cleanRows),
      };
      return node;
    }
    if (type === 'blogCopyTable') {
      const attrs = object(input.attrs);
      const colLabel = string(attrs.colLabel ?? '表单字段', 60).trim() || '表单字段';
      const colValue = string(attrs.colValue ?? '填写值（点击复制 · 悬停看说明）', 80).trim() || '填写值';
      const note = string(attrs.note ?? '', 300).trim();
      const rawRows = string(attrs.rows ?? '[]', 16384);
      let parsedRows: unknown;
      try {
        parsedRows = JSON.parse(rawRows);
      } catch {
        throw new Error('invalid_request');
      }
      if (!Array.isArray(parsedRows) || parsedRows.length < 1 || parsedRows.length > 30) {
        throw new Error('invalid_request');
      }
      const cleanRows: BlogCopyTableRow[] = parsedRows.map((item) => {
        const row = object(item);
        const label = string(row.label ?? '', 80).trim();
        const sub = string(row.sub ?? '', 80).trim();
        const value = string(row.value ?? '', 200).trim();
        const tip = string(row.tip ?? '', 240).trim();
        if (!label || !value) throw new Error('invalid_request');
        return { label, ...(sub ? { sub } : {}), value, ...(tip ? { tip } : {}) };
      });
      node.attrs = {
        colLabel,
        colValue,
        note,
        rows: JSON.stringify(cleanRows),
      };
      return node;
    }
    if (type === 'heading') node.attrs = { level: object(input.attrs).level === 3 ? 3 : 2 };
    if (type === 'orderedList') {
      const start = object(input.attrs ?? {}).start;
      if (typeof start === 'number' && Number.isSafeInteger(start) && start > 0) node.attrs = { start };
    }
    if (type === 'codeBlock' && input.attrs) {
      const rawAttrs = object(input.attrs);
      const nextAttrs: Record<string, string> = {};
      const language = rawAttrs.language;
      if (typeof language === 'string' && /^[a-z0-9+-]{1,30}$/i.test(language)) {
        nextAttrs.language = language;
      }
      if (typeof rawAttrs.label === 'string' && rawAttrs.label.trim()) {
        nextAttrs.label = string(rawAttrs.label.trim(), 80);
      }
      if (typeof rawAttrs.copyToast === 'string' && rawAttrs.copyToast.trim()) {
        nextAttrs.copyToast = string(rawAttrs.copyToast.trim(), 160);
      }
      if (Object.keys(nextAttrs).length) node.attrs = nextAttrs;
    }
    if (Array.isArray(input.content)) node.content = input.content.map(child => cleanNode(child, depth + 1));
    return node;
  }

  const rawSlug = source.slug === undefined || source.slug === null ? '' : string(source.slug, 96).trim();
  const slug = rawSlug ? stripBlogSlugYear(rawSlug).toLowerCase() : '';
  if (slug && !isValidBlogSlugSegment(slug)) throw new Error('invalid_slug');

  const doc = cleanNode(source.doc, 0);
  const media = blogMediaIds(doc);
  if (media.length > BLOG_MEDIA_LIMIT) throw new Error('too_many_media');
  if (blogDiagramCount(doc) > BLOG_DIAGRAM_LIMIT) throw new Error('invalid_request');
  if (blogBookmarkCount(doc) > BLOG_BOOKMARK_LIMIT) throw new Error('too_many_bookmarks');
  if (publish && !media.length && !hasDiagrams(doc) && !hasBookmarks(doc) && !hasText(doc)) {
    throw new Error('invalid_request');
  }
  return slug ? { title, summary, tags, doc, slug } : { title, summary, tags, doc };
}

function hasText(node: BlogNode): boolean {
  return Boolean(node.text?.trim() || node.content?.some(hasText));
}

function hasDiagrams(node: BlogNode): boolean {
  if (node.type === 'blogDiagram') {
    const svg = typeof node.attrs?.svg === 'string' ? node.attrs.svg.trim() : '';
    const data = typeof node.attrs?.data === 'string' ? node.attrs.data.trim() : '';
    if (svg || data) return true;
  }
  return Boolean(node.content?.some(hasDiagrams));
}

function hasBookmarks(node: BlogNode): boolean {
  if (node.type === 'blogBookmark') {
    return typeof node.attrs?.url === 'string' && Boolean(node.attrs.url.trim());
  }
  return Boolean(node.content?.some(hasBookmarks));
}

export function blogDiagramCount(doc: BlogNode): number {
  let count = 0;
  function visit(node: BlogNode) {
    if (node.type === 'blogDiagram') count++;
    node.content?.forEach(visit);
  }
  visit(doc);
  return count;
}

export function blogBookmarkCount(doc: BlogNode): number {
  let count = 0;
  function visit(node: BlogNode) {
    if (node.type === 'blogBookmark') count++;
    node.content?.forEach(visit);
  }
  visit(doc);
  return count;
}

export function stripDiagramEditorData(version: BlogVersion): BlogVersion {
  function stripNode(node: BlogNode): BlogNode {
    if (node.type === 'blogDiagram' && node.attrs) {
      const { data: _omitted, ...publicAttrs } = node.attrs;
      return { ...node, attrs: publicAttrs };
    }
    if (!node.content) return node;
    return { ...node, content: node.content.map(stripNode) };
  }
  return { ...version, doc: stripNode(version.doc) };
}

export function blogMediaIds(doc: BlogNode): string[] {
  const ids = new Set<string>();
  function visit(node: BlogNode) {
    if (node.type === 'blogMedia' && typeof node.attrs?.mediaId === 'string') ids.add(node.attrs.mediaId);
    node.content?.forEach(visit);
  }
  visit(doc);
  return [...ids];
}
