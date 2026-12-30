import {
  blogMediaType,
  bookmarkHost,
  isSafeBlogSvg,
  normalizeBookmarkTags,
  normalizeBookmarkUrl,
  type BlogBookmarkAttrs,
  type BlogCopyTableRow,
  type BlogNode,
} from './blog-content.ts';
import { SITE_NAME, SITE_URL } from './site.ts';

export const BLOG_TAG_TONES = new Map<string, string>([
  ['随笔', 'notes'],
  ['项目', 'project'],
  ['AI', 'ai'],
  ['清单', 'curated'],
  ['藏宝图', 'curated'],
  ['未来预测', 'forecast'],
]);

const BLOG_DATE_FORMAT = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function escapeHtml(value: unknown = ''): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] as string
  ));
}

export function formatBlogDate(value: string | null | undefined): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return BLOG_DATE_FORMAT.format(parsed).replaceAll('/', '.');
}

export function hasDistinctBlogUpdateDate(
  publishedAt: string | null | undefined,
  publishedUpdatedAt: string | null | undefined,
): boolean {
  if (!publishedAt || !publishedUpdatedAt) return false;
  return Date.parse(publishedUpdatedAt) > Date.parse(publishedAt)
    && formatBlogDate(publishedUpdatedAt) !== formatBlogDate(publishedAt);
}

export function blogStaticMediaUrl(postId: string, mediaId: string): string {
  return `/blog/media/${encodeURIComponent(postId)}/${encodeURIComponent(mediaId)}`;
}

export interface BlogCover {
  id: string;
  url: string;
  alt: string;
}

export function firstBlogCoverMedia(postId: string, doc: BlogNode | null | undefined): BlogCover | null {
  if (!doc) return null;
  let found: BlogCover | null = null;
  function visit(node: BlogNode) {
    if (found) return;
    if (node.type === 'blogMedia' && typeof node.attrs?.mediaId === 'string') {
      const mediaId = node.attrs.mediaId;
      const mime = blogMediaType(mediaId);
      if (mime?.startsWith('image/')) {
        found = {
          id: mediaId,
          url: blogStaticMediaUrl(postId, mediaId),
          alt: typeof node.attrs.alt === 'string' ? node.attrs.alt : '',
        };
        return;
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) visit(child);
    }
  }
  visit(doc);
  return found;
}

export function blogTagTone(tag: string): string {
  return BLOG_TAG_TONES.get(tag) ?? 'neutral';
}

// ─── Zero-dependency SVG sanitizer (build-time equivalent of sanitizeDiagramSvg) ───

const ALLOWED_SVG_TAG_MAP = new Map<string, string>([
  'svg', 'g', 'defs', 'style', 'title', 'desc', 'metadata',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath',
  'marker', 'clipPath', 'mask', 'pattern', 'symbol', 'use',
  'linearGradient', 'radialGradient', 'stop',
  'filter', 'feBlend', 'feColorMatrix', 'feComposite', 'feFlood', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feOffset',
  'image',
].map((tag) => [tag.toLowerCase(), tag]));

const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const UNSAFE_STYLE_ATTR = /(?:javascript|vbscript|expression|url\s*\(\s*['"]?(?:https?:|\/\/))/i;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&');
}

function sanitizeStyleText(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/url\s*\(\s*(['"]?)(?!#)(?:javascript:|vbscript:|https?:|\/\/)[^)]*\1\s*\)/gi, '');
}

function isSafeSvgHref(value: string): boolean {
  const trimmed = decodeXmlEntities(value).trim();
  return trimmed.startsWith('#') || SAFE_DATA_IMAGE.test(trimmed);
}

interface SvgElementNode {
  tag: string;
  attrs: Map<string, string>;
  children: (SvgElementNode | string)[];
}

function parseSvgAttributes(raw: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of raw.matchAll(attrRe)) {
    const name = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs.set(name, decodeXmlEntities(value));
  }
  return attrs;
}

function cleanSvgAttrs(tag: string, rawAttrs: Map<string, string>): Map<string, string> {
  const cleaned = new Map<string, string>();
  for (const [name, value] of rawAttrs) {
    const lower = name.toLowerCase();
    const trimmed = value.trim();
    if (lower.startsWith('on')) continue;
    if (lower === 'href' || lower === 'xlink:href') {
      if (!isSafeSvgHref(trimmed)) continue;
    }
    if (lower === 'style' && UNSAFE_STYLE_ATTR.test(trimmed)) continue;
    cleaned.set(name, value);
  }

  if (tag === 'svg') {
    const widthAttr = cleaned.get('width');
    const heightAttr = cleaned.get('height');
    if (!cleaned.has('viewBox') && widthAttr && heightAttr) {
      const w = parseFloat(widthAttr);
      const h = parseFloat(heightAttr);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        cleaned.set('viewBox', `0 0 ${w} ${h}`);
      }
    }
    cleaned.delete('width');
    cleaned.delete('height');
    cleaned.set('preserveAspectRatio', 'xMidYMid meet');
    const existingClass = (cleaned.get('class') || '').split(/\s+/).filter(Boolean);
    if (!existingClass.includes('diagram-svg')) existingClass.push('diagram-svg');
    cleaned.set('class', existingClass.join(' '));
  }
  return cleaned;
}

function serializeSvgNode(node: SvgElementNode | string): string {
  if (typeof node === 'string') return escapeHtml(node);
  const attrString = [...node.attrs.entries()]
    .map(([name, value]) => ` ${name}="${escapeHtml(value)}"`)
    .join('');
  if (node.tag === 'style') {
    const rawCss = node.children.filter((c): c is string => typeof c === 'string').join('');
    const safeCss = sanitizeStyleText(rawCss).replace(/<\s*\/\s*style/gi, '');
    return `<style${attrString}>${safeCss}</style>`;
  }
  if (node.children.length === 0) return `<${node.tag}${attrString} />`;
  return `<${node.tag}${attrString}>${node.children.map(serializeSvgNode).join('')}</${node.tag}>`;
}

export function sanitizeBlogSvgString(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  if (!trimmed || !isSafeBlogSvg(trimmed)) return null;

  // Strip XML prolog, DOCTYPE, comments and unwrap CDATA before tokenizing.
  const stripped = trimmed
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, text) => escapeHtml(text));

  const tokenRe = /<(\/?)([a-zA-Z_:][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)>|([^<]+)/g;
  const stack: { node: SvgElementNode | null; tagLower: string; skip: boolean }[] = [];
  let root: SvgElementNode | null = null;

  for (const match of stripped.matchAll(tokenRe)) {
    const [, isClose, rawTag, rawAttrStr, isSelfClose, textChunk] = match;
    if (textChunk !== undefined) {
      const top = stack.at(-1);
      if (top && !top.skip && top.node) {
        top.node.children.push(decodeXmlEntities(textChunk));
      }
      continue;
    }

    const localName = rawTag.includes(':') ? rawTag.split(':').pop()! : rawTag;
    const tagLower = localName.toLowerCase();

    if (isClose) {
      while (stack.length > 0) {
        const popped = stack.pop()!;
        if (popped.tagLower === tagLower) break;
      }
      continue;
    }

    const parent = stack.at(-1);
    const parentSkipped = parent?.skip ?? false;
    const canonicalTag = ALLOWED_SVG_TAG_MAP.get(tagLower);

    if (!parent && canonicalTag !== 'svg') return null;

    if (parentSkipped || !canonicalTag) {
      if (!isSelfClose) stack.push({ node: null, tagLower, skip: true });
      continue;
    }

    const element: SvgElementNode = {
      tag: canonicalTag,
      attrs: cleanSvgAttrs(canonicalTag, parseSvgAttributes(rawAttrStr || '')),
      children: [],
    };
    if (!root) {
      root = element;
    } else if (parent?.node) {
      parent.node.children.push(element);
    }
    if (!isSelfClose) {
      stack.push({ node: element, tagLower, skip: false });
    }
  }

  if (!root || root.tag !== 'svg') return null;
  return serializeSvgNode(root);
}

// ─── Bookmark static HTML rendering ───────────────────────────────────────

function bookmarkAttrsFromNode(node: BlogNode): BlogBookmarkAttrs | null {
  const raw = node.attrs ?? {};
  const url = normalizeBookmarkUrl(String(raw.url ?? ''));
  if (!url) return null;
  return {
    url,
    title: String(raw.title ?? '').trim() || bookmarkHost(url),
    description: String(raw.description ?? '').trim(),
    tip: String(raw.tip ?? '').trim(),
    tags: normalizeBookmarkTags(String(raw.tags ?? '')),
    addedAt: String(raw.addedAt ?? '').trim(),
    status: raw.status === 'archived' ? 'archived' : 'active',
    ...(raw.sponsored === true ? { sponsored: true } : {}),
  };
}

function renderBookmarkCard(attrs: BlogBookmarkAttrs, latestEdition?: string): string {
  const host = bookmarkHost(attrs.url);
  const archived = attrs.status === 'archived';
  const tags = attrs.tags.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
  const isLatest = Boolean(latestEdition && attrs.addedAt && attrs.addedAt === latestEdition && !archived);
  const initial = (host.replace(/[^a-z0-9\u4e00-\u9fa5]/gi, '')[0] || 'W').toUpperCase();
  const rel = attrs.sponsored ? 'noopener sponsored' : 'noopener noreferrer';

  const metaParts: string[] = [];
  if (archived) metaParts.push('<span class="bookmark-pill is-archived">已失效</span>');
  if (attrs.addedAt) {
    metaParts.push(`<span class="bookmark-pill${isLatest ? ' is-new' : ''}">${escapeHtml(isLatest ? `新 · ${attrs.addedAt}` : attrs.addedAt)}</span>`);
  }

  const tagsHtml = tags.length
    ? `<div class="bookmark-tags">${tags.map((tag) => `<span class="bookmark-tag">${escapeHtml(tag)}</span>`).join('')}</div>`
    : '';

  return [
    `<div class="blog-bookmark-card${archived ? ' is-archived' : ''}"`,
    ' data-blog-bookmark="true"',
    ` data-url="${escapeHtml(attrs.url)}"`,
    ` data-title="${escapeHtml(attrs.title)}"`,
    ` data-description="${escapeHtml(attrs.description)}"`,
    ` data-tip="${escapeHtml(attrs.tip)}"`,
    ` data-tags="${escapeHtml(attrs.tags)}"`,
    ` data-added-at="${escapeHtml(attrs.addedAt)}"`,
    ` data-status="${archived ? 'archived' : 'active'}"`,
    attrs.sponsored ? ' data-sponsored="true"' : '',
    '>',
    `<div class="bookmark-card-inner${archived ? ' is-archived' : ''}">`,
    '<div class="bookmark-card-head">',
    '<div class="bookmark-identity">',
    `<span class="bookmark-badge" aria-hidden="true">${escapeHtml(initial)}</span>`,
    '<div class="bookmark-title-wrap">',
    `<a class="bookmark-link" href="${escapeHtml(attrs.url)}" target="_blank" rel="${rel}">${escapeHtml(attrs.title)}<span class="bookmark-arrow" aria-hidden="true">↗</span></a>`,
    `<span class="bookmark-host">${escapeHtml(host)}</span>`,
    '</div>',
    '</div>',
    metaParts.length ? `<div class="bookmark-meta">${metaParts.join('')}</div>` : '',
    '</div>',
    attrs.description ? `<p class="bookmark-desc">${escapeHtml(attrs.description)}</p>` : '',
    attrs.tip ? `<p class="bookmark-tip"><span class="bookmark-tip-label">怎么玩</span><span>${escapeHtml(attrs.tip)}</span></p>` : '',
    tagsHtml,
    '</div>',
    '</div>',
  ].join('');
}

function renderInlineCellText(raw: string): string {
  const escaped = escapeHtml(raw);
  return escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

// ─── Tiptap JSON -> Static HTML + TOC ─────────────────────────────────────

export interface BlogTocItem {
  id: string;
  level: 2 | 3;
  text: string;
}

export interface RenderedBlogArticle {
  bodyHtml: string;
  toc: BlogTocItem[];
  hasBookmarks: boolean;
}

function nodePlainText(node: BlogNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return ' ';
  return (node.content ?? []).map(nodePlainText).join('');
}

function boundedWidth(value: unknown): number {
  return Math.round(Math.max(20, Math.min(100, Number(value) || 100)));
}

function safeLinkHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, SITE_URL);
    if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) return null;
    return trimmed;
  } catch {
    return null;
  }
}

export function renderBlogDoc(postId: string, doc: BlogNode): RenderedBlogArticle {
  // Pass 1: collect headings (matching original TOC rule) and bookmark editions.
  const headingNodes: { node: BlogNode; level: 2 | 3; text: string }[] = [];
  const editionCounts = new Map<string, number>();
  let bookmarkCount = 0;

  function scan(node: BlogNode) {
    if (node.type === 'heading') {
      const text = nodePlainText(node).trim();
      if (text) {
        headingNodes.push({ node, level: node.attrs?.level === 3 ? 3 : 2, text });
      }
    } else if (node.type === 'blogBookmark') {
      const attrs = bookmarkAttrsFromNode(node);
      if (attrs) {
        bookmarkCount++;
        if (attrs.addedAt && attrs.status === 'active') {
          editionCounts.set(attrs.addedAt, (editionCounts.get(attrs.addedAt) ?? 0) + 1);
        }
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) scan(child);
    }
  }
  scan(doc);

  const h2s = headingNodes.filter((item) => item.level === 2);
  const toc: BlogTocItem[] = [];
  const headingIdByNode = new WeakMap<BlogNode, string>();
  if (h2s.length >= 2) {
    const includeH3 = h2s.length <= 4 && headingNodes.length <= 16;
    const selected = includeH3 ? headingNodes : h2s;
    selected.forEach((item, index) => {
      const id = `section-${index + 1}`;
      headingIdByNode.set(item.node, id);
      toc.push({ id, level: item.level, text: item.text });
    });
  }

  const editions = [...editionCounts.keys()].sort((a, b) => b.localeCompare(a, 'en'));
  const latestEdition = editions.length >= 2 ? editions[0] : undefined;
  let copyTableIndex = 0;

  // Pass 2: render clean semantic HTML.
  function renderChildren(node: BlogNode): string {
    return (node.content ?? []).map(renderNode).join('');
  }

  function renderText(node: BlogNode): string {
    let html = escapeHtml(node.text ?? '');
    for (const mark of node.marks ?? []) {
      switch (mark.type) {
        case 'bold':
          html = `<strong>${html}</strong>`;
          break;
        case 'accent':
          html = `<span class="text-accent">${html}</span>`;
          break;
        case 'italic':
          html = `<em>${html}</em>`;
          break;
        case 'strike':
          html = `<s>${html}</s>`;
          break;
        case 'code':
          html = `<code>${html}</code>`;
          break;
        case 'underline':
          html = `<u>${html}</u>`;
          break;
        case 'link': {
          const href = safeLinkHref(mark.attrs?.href ?? '');
          if (href) {
            const isExternal = /^https?:\/\//i.test(href) && !href.startsWith(SITE_URL);
            const rel = mark.attrs?.sponsored ? 'noopener sponsored' : 'noopener noreferrer';
            const target = isExternal ? ` target="_blank" rel="${rel}"` : '';
            html = `<a href="${escapeHtml(href)}"${target}>${html}</a>`;
          }
          break;
        }
        default:
          break;
      }
    }
    return html;
  }

  function renderNode(node: BlogNode): string {
    switch (node.type) {
      case 'doc':
        return renderChildren(node);
      case 'paragraph':
        return `<p>${renderChildren(node)}</p>`;
      case 'heading': {
        const level = node.attrs?.level === 3 ? 3 : 2;
        const id = headingIdByNode.get(node);
        const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
        return `<h${level}${idAttr}>${renderChildren(node)}</h${level}>`;
      }
      case 'blockquote':
        return `<blockquote>${renderChildren(node)}</blockquote>`;
      case 'codeBlock': {
        const lang = typeof node.attrs?.language === 'string' && /^[a-z0-9+-]{1,30}$/i.test(node.attrs.language)
          ? node.attrs.language
          : '';
        const classAttr = lang ? ` class="language-${escapeHtml(lang)}"` : '';
        const upper = (lang || 'code').toUpperCase();
        const customLabel = typeof node.attrs?.label === 'string' ? node.attrs.label.trim() : '';
        const copyToast = typeof node.attrs?.copyToast === 'string' ? node.attrs.copyToast.trim() : '';
        const barLabel = customLabel || upper;
        const toastAttr = copyToast ? ` data-copy-toast="${escapeHtml(copyToast)}"` : '';
        return `<div class="code-block-shell"><div class="code-block-bar"><span class="code-block-lang">${escapeHtml(barLabel)}</span><button type="button" class="code-copy-btn"${toastAttr}>一键复制</button></div><pre><code${classAttr}>${renderChildren(node)}</code></pre></div>`;
      }
      case 'bulletList':
        return `<ul>${renderChildren(node)}</ul>`;
      case 'orderedList': {
        const start = typeof node.attrs?.start === 'number' && Number.isSafeInteger(node.attrs.start) && node.attrs.start > 1
          ? ` start="${node.attrs.start}"`
          : '';
        return `<ol${start}>${renderChildren(node)}</ol>`;
      }
      case 'listItem':
        return `<li>${renderChildren(node)}</li>`;
      case 'horizontalRule':
        return '<hr>';
      case 'hardBreak':
        return '<br>';
      case 'text':
        return renderText(node);
      case 'blogMedia': {
        const mediaId = typeof node.attrs?.mediaId === 'string' ? node.attrs.mediaId : '';
        const mime = blogMediaType(mediaId);
        const width = boundedWidth(node.attrs?.width);
        const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt : '';
        if (!mime) {
          return `<figure style="width: ${width}%"><p class="media-error">找不到这个媒体文件。</p></figure>`;
        }
        const src = blogStaticMediaUrl(postId, mediaId);
        const inner = mime.startsWith('video/')
          ? `<video controls playsinline preload="metadata" aria-label="${escapeHtml(alt || '文章视频')}" src="${escapeHtml(src)}"></video>`
          : `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`;
        return `<figure data-media-id="${escapeHtml(mediaId)}" data-alt="${escapeHtml(alt)}" style="width: ${width}%">${inner}</figure>`;
      }
      case 'blogImage': {
        const src = typeof node.attrs?.src === 'string' ? node.attrs.src.trim() : '';
        if (!/^\/blog\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp|gif|avif)$/i.test(src) || src.includes('..')) {
          return '';
        }
        const width = boundedWidth(node.attrs?.width);
        const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt.trim() : '';
        const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption.trim() : '';
        const captionHtml = caption ? `<figcaption class="blog-image-caption">${escapeHtml(caption)}</figcaption>` : '';
        return `<figure class="blog-image-figure" style="width: ${width}%"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">${captionHtml}</figure>`;
      }
      case 'blogTable': {
        const raw = node.attrs ?? {};
        const caption = typeof raw.caption === 'string' ? raw.caption.trim() : '';
        let headers: string[] = [];
        let rows: string[][] = [];
        try {
          const parsedHeaders = JSON.parse(String(raw.headers ?? '[]'));
          const parsedRows = JSON.parse(String(raw.rows ?? '[]'));
          if (Array.isArray(parsedHeaders)) headers = parsedHeaders.map((h) => String(h ?? '').trim()).filter(Boolean);
          if (Array.isArray(parsedRows)) rows = parsedRows.filter(Array.isArray).map((r) => r.map((c) => String(c ?? '')));
        } catch {
          return '';
        }
        if (headers.length < 2 || !rows.length) return '';
        const theadHtml = headers.map((header) => `<th scope="col">${escapeHtml(header)}</th>`).join('');
        const tbodyHtml = rows
          .map((row) => {
            const cells = headers
              .map((_, index) => {
                const cellHtml = renderInlineCellText(row[index] ?? '');
                return index === 0 ? `<th scope="row">${cellHtml}</th>` : `<td>${cellHtml}</td>`;
              })
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');
        const ariaLabel = caption ? ` aria-label="${escapeHtml(caption)}"` : '';
        const captionHtml = caption ? `<p class="blog-table-caption">${escapeHtml(caption)}</p>` : '';
        return `<div class="blog-table-shell" role="region" tabindex="0"${ariaLabel}><table class="blog-table"><thead><tr>${theadHtml}</tr></thead><tbody>${tbodyHtml}</tbody></table>${captionHtml}</div>`;
      }
      case 'blogDiagram': {
        const width = boundedWidth(node.attrs?.width);
        const engine = typeof node.attrs?.engine === 'string' && node.attrs.engine ? node.attrs.engine : 'excalidraw';
        const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption.trim() : '';
        const svg = typeof node.attrs?.svg === 'string' ? sanitizeBlogSvgString(node.attrs.svg) : null;
        const stage = svg ?? '<p class="diagram-placeholder">画板内容为空。</p>';
        const captionHtml = caption ? `<figcaption class="diagram-caption">${escapeHtml(caption)}</figcaption>` : '';
        return `<figure class="diagram-figure" data-diagram-engine="${escapeHtml(engine)}" style="width: ${width}%"><div class="diagram-stage">${stage}</div>${captionHtml}</figure>`;
      }
      case 'blogBookmark': {
        const attrs = bookmarkAttrsFromNode(node);
        return attrs ? renderBookmarkCard(attrs, latestEdition) : '';
      }
      case 'blogCopyTable': {
        const raw = node.attrs ?? {};
        const colLabel = String(raw.colLabel ?? '表单字段').trim() || '表单字段';
        const colValue = String(raw.colValue ?? '填写值（点击复制 · 悬停看说明）').trim() || '填写值';
        const note = String(raw.note ?? '').trim();
        let rows: BlogCopyTableRow[] = [];
        try {
          const parsed = JSON.parse(String(raw.rows ?? '[]'));
          if (Array.isArray(parsed)) rows = parsed;
        } catch {
          rows = [];
        }
        if (!rows.length) return '';
        copyTableIndex++;
        const tablePrefix = `copy-tbl-${copyTableIndex}`;
        const copyIconSvg = '<svg class="copy-icon-default" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.5"/><path d="M10.75 5.25V3.5A1.25 1.25 0 0 0 9.5 2.25h-6A1.25 1.25 0 0 0 2.25 3.5v6A1.25 1.25 0 0 0 3.5 10.75h1.75"/></svg>';
        const checkIconSvg = '<svg class="copy-icon-check" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

        const rowsHtml = rows.map((row, idx) => {
          const tipId = `${tablePrefix}-tip-${idx + 1}`;
          const hasTip = Boolean(row.tip);
          const subHtml = row.sub ? `<span class="copy-table-sub">${escapeHtml(row.sub)}</span>` : '';
          const descAttr = hasTip ? ` aria-describedby="${escapeHtml(tipId)}"` : '';
          const tipHtml = hasTip
            ? `<span id="${escapeHtml(tipId)}" role="tooltip" class="copy-table-tip">${escapeHtml(row.tip)}</span>`
            : '';
          return [
            '<tr>',
            `<th scope="row"><span class="copy-table-field">${escapeHtml(row.label)}</span>${subHtml}</th>`,
            `<td class="copy-table-cell" data-col-label="${escapeHtml(colValue)}">`,
            `<button type="button" class="copy-table-btn" data-copy-value="${escapeHtml(row.value)}" data-copy-label="${escapeHtml(row.label)}"${descAttr}>`,
            `<code class="copy-table-val">${escapeHtml(row.value)}</code>`,
            `<span class="copy-table-action" aria-hidden="true">${copyIconSvg}${checkIconSvg}<span class="copy-table-action-text">复制</span></span>`,
            '</button>',
            '<span class="visually-hidden" role="status"></span>',
            tipHtml,
            '</td>',
            '</tr>',
          ].join('');
        }).join('');

        const noteHtml = note ? `<p class="copy-table-note">${escapeHtml(note)}</p>` : '';
        return [
          `<div class="copy-table-shell" role="region" aria-label="${escapeHtml(colLabel)}速查表">`,
          '<table class="copy-table">',
          `<thead><tr><th scope="col">${escapeHtml(colLabel)}</th><th scope="col">${escapeHtml(colValue)}</th></tr></thead>`,
          `<tbody>${rowsHtml}</tbody>`,
          '</table>',
          noteHtml,
          '</div>',
        ].join('');
      }
      default:
        return '';
    }
  }

  return {
    bodyHtml: renderNode(doc),
    toc,
    hasBookmarks: bookmarkCount > 0,
  };
}

export function buildBlogPostingJsonLd(post: {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  publishedUpdatedAt: string;
  tags: string[];
  coverUrl?: string | null;
  wordCount?: number;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    url: post.url,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': post.url,
    },
    datePublished: post.publishedAt,
    dateModified: post.publishedUpdatedAt || post.publishedAt,
    inLanguage: 'zh-CN',
    ...(post.tags.length ? { keywords: post.tags.join(', ') } : {}),
    ...(post.coverUrl ? { image: [post.coverUrl] } : {}),
    ...(post.wordCount && post.wordCount > 0 ? { wordCount: post.wordCount } : {}),
    author: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/og/snail-mark.jpg`,
      },
    },
  };
}
