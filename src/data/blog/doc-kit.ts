// Typed Tiptap BlogNode builders for editorial SSG blog posts.
import type { BlogCopyTableRow, BlogNode } from '../../lib/blog-content.ts';

export type InlinePart = string | BlogNode;

function toInlineNodes(parts: InlinePart[]): BlogNode[] {
  return parts
    .filter((part) => (typeof part === 'string' ? part.length > 0 : true))
    .map((part) => (typeof part === 'string' ? { type: 'text', text: part } : part));
}

export function bold(text: string): BlogNode {
  return { type: 'text', text, marks: [{ type: 'bold' }] };
}

export function italic(text: string): BlogNode {
  return { type: 'text', text, marks: [{ type: 'italic' }] };
}

export function redBold(text: string): BlogNode {
  return { type: 'text', text, marks: [{ type: 'bold' }, { type: 'accent' }] };
}

export function code(text: string): BlogNode {
  return { type: 'text', text, marks: [{ type: 'code' }] };
}

export function link(
  text: string,
  href: string,
  opts: boolean | { bold?: boolean; sponsored?: boolean } = false,
): BlogNode {
  const isBold = typeof opts === 'boolean' ? opts : Boolean(opts.bold);
  const sponsored = typeof opts === 'object' && opts.sponsored === true;
  return {
    type: 'text',
    text,
    marks: [
      ...(isBold ? [{ type: 'bold' }] : []),
      { type: 'link', attrs: sponsored ? { href, sponsored: true } : { href } },
    ],
  };
}

export function sponsoredLink(text: string, href: string, isBold = true): BlogNode {
  return link(text, href, { bold: isBold, sponsored: true });
}

export function h2(text: string): BlogNode {
  return { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] };
}

export function h3(text: string): BlogNode {
  return { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] };
}

export function p(...parts: InlinePart[]): BlogNode {
  return { type: 'paragraph', content: toInlineNodes(parts) };
}

export function quote(...parts: InlinePart[]): BlogNode {
  return { type: 'blockquote', content: [p(...parts)] };
}

export function ul(items: (InlinePart | InlinePart[])[]): BlogNode {
  return {
    type: 'bulletList',
    content: items.map((item) => ({
      type: 'listItem',
      content: [p(...(Array.isArray(item) ? item : [item]))],
    })),
  };
}

export function ol(items: (InlinePart | InlinePart[])[]): BlogNode {
  return {
    type: 'orderedList',
    content: items.map((item) => ({
      type: 'listItem',
      content: [p(...(Array.isArray(item) ? item : [item]))],
    })),
  };
}

export function codeBlock(
  source: string,
  language = 'bash',
  opts?: { label?: string; copyToast?: string },
): BlogNode {
  return {
    type: 'codeBlock',
    attrs: {
      language,
      ...(opts?.label ? { label: opts.label } : {}),
      ...(opts?.copyToast ? { copyToast: opts.copyToast } : {}),
    },
    content: [{ type: 'text', text: source.trim() }],
  };
}

export function staticImage(opts: {
  src: string;
  alt: string;
  caption?: string;
  width?: number;
}): BlogNode {
  return {
    type: 'blogImage',
    attrs: {
      src: opts.src,
      alt: opts.alt,
      width: opts.width ?? 85,
      ...(opts.caption ? { caption: opts.caption } : {}),
    },
  };
}

export function table(opts: {
  caption?: string;
  headers: string[];
  rows: string[][];
}): BlogNode {
  return {
    type: 'blogTable',
    attrs: {
      ...(opts.caption ? { caption: opts.caption } : {}),
      headers: JSON.stringify(opts.headers),
      rows: JSON.stringify(opts.rows),
    },
  };
}

export function diagram(svg: string, caption: string, width = 100): BlogNode {
  return {
    type: 'blogDiagram',
    attrs: {
      engine: 'excalidraw',
      svg,
      width,
      caption,
    },
  };
}

export function bookmark(opts: {
  url: string;
  title: string;
  description: string;
  tip?: string;
  tags: string;
  addedAt?: string;
  status?: 'active' | 'archived';
  sponsored?: boolean;
}): BlogNode {
  return {
    type: 'blogBookmark',
    attrs: {
      url: opts.url,
      title: opts.title,
      description: opts.description,
      tip: opts.tip ?? '',
      tags: opts.tags,
      addedAt: opts.addedAt ?? '2026.12',
      status: opts.status ?? 'active',
      ...(opts.sponsored ? { sponsored: true } : {}),
    },
  };
}

export function copyTable(opts: {
  colLabel?: string;
  colValue?: string;
  note?: string;
  rows: BlogCopyTableRow[];
}): BlogNode {
  return {
    type: 'blogCopyTable',
    attrs: {
      colLabel: opts.colLabel ?? '结账表单字段',
      colValue: opts.colValue ?? '填写值（点击默认复制 · 悬停看说明）',
      note: opts.note ?? '',
      rows: JSON.stringify(opts.rows),
    },
  };
}

export function doc(...content: BlogNode[]): BlogNode {
  return { type: 'doc', content };
}
