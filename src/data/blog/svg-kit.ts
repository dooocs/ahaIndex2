// Editorial SVG diagram primitives styled to match 向上研究所 warm archival paper.
// Outputs pure, sanitizer-safe SVG (no <foreignObject>, no <script>, unique marker IDs per diagram).

export type SvgTone = 'neutral' | 'warm' | 'accent' | 'teal' | 'blue' | 'ochre' | 'ink';

export const PALETTE = {
  bg: '#faf7ef',
  surface: '#fffdf8',
  warm: '#f3ece0',
  warmDeep: '#e8dfd0',
  ink: '#241d16',
  muted: '#61564a',
  faint: '#6f6458',
  line: '#d6c9b8',
  strongLine: '#b7a692',
  accent: '#9f392e',
  accentBg: '#f6e6e2',
  accentBorder: '#d39389',
  teal: '#215c4c',
  tealBg: '#e4f0ec',
  tealBorder: '#89b7aa',
  blue: '#2f5373',
  blueBg: '#e6eef5',
  blueBorder: '#8faec9',
  ochre: '#9a5b1f',
  ochreBg: '#f6ebd9',
  ochreBorder: '#d6ae7b',
} as const;

const TONE_STYLES: Record<SvgTone, { fill: string; stroke: string; title: string; text: string; badgeBg: string; badgeText: string; stripe: string }> = {
  neutral: {
    fill: PALETTE.surface,
    stroke: PALETTE.line,
    title: PALETTE.ink,
    text: PALETTE.muted,
    badgeBg: PALETTE.warm,
    badgeText: PALETTE.muted,
    stripe: PALETTE.strongLine,
  },
  warm: {
    fill: PALETTE.warm,
    stroke: PALETTE.strongLine,
    title: PALETTE.ink,
    text: PALETTE.muted,
    badgeBg: PALETTE.surface,
    badgeText: PALETTE.ink,
    stripe: PALETTE.strongLine,
  },
  accent: {
    fill: PALETTE.accentBg,
    stroke: PALETTE.accentBorder,
    title: '#7e2a20',
    text: '#5c3c36',
    badgeBg: PALETTE.accent,
    badgeText: '#ffffff',
    stripe: PALETTE.accent,
  },
  teal: {
    fill: PALETTE.tealBg,
    stroke: PALETTE.tealBorder,
    title: '#184a3d',
    text: '#32534a',
    badgeBg: PALETTE.teal,
    badgeText: '#ffffff',
    stripe: PALETTE.teal,
  },
  blue: {
    fill: PALETTE.blueBg,
    stroke: PALETTE.blueBorder,
    title: '#203f59',
    text: '#395267',
    badgeBg: PALETTE.blue,
    badgeText: '#ffffff',
    stripe: PALETTE.blue,
  },
  ochre: {
    fill: PALETTE.ochreBg,
    stroke: PALETTE.ochreBorder,
    title: '#754414',
    text: '#5e452b',
    badgeBg: PALETTE.ochre,
    badgeText: '#ffffff',
    stripe: PALETTE.ochre,
  },
  ink: {
    fill: '#2b241d',
    stroke: '#241d16',
    title: '#faf7ef',
    text: '#d6c9b8',
    badgeBg: PALETTE.accent,
    badgeText: '#ffffff',
    stripe: PALETTE.accent,
  },
};

export const FONT_SANS = "system-ui,-apple-system,'PingFang SC','Noto Sans SC','Microsoft YaHei',sans-serif";
export const FONT_MONO = "ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace";

export function escXml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string
  ));
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += ch.codePointAt(0)! >= 0x2e80 ? 1.04 : 0.62;
  }
  return Math.ceil(units * fontSize);
}

export function svgCanvas(opts: {
  prefix: string;
  height: number;
  title: string;
  subtitle?: string;
  footer?: string;
  body: string;
}): string {
  const { prefix, height, title, subtitle, footer, body } = opts;
  const markers = [
    ['ink', PALETTE.ink],
    ['muted', PALETTE.muted],
    ['accent', PALETTE.accent],
    ['teal', PALETTE.teal],
    ['blue', PALETTE.blue],
    ['ochre', PALETTE.ochre],
  ]
    .map(
      ([name, color]) =>
        `<marker id="${prefix}-arr-${name}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="${color}" /></marker>`,
    )
    .join('');

  const headerParts = [
    `<rect x="0" y="0" width="800" height="${height}" rx="8" fill="${PALETTE.bg}" />`,
    `<rect x="0" y="0" width="800" height="4" fill="${PALETTE.accent}" />`,
    `<text x="24" y="32" font-family="${FONT_SANS}" font-size="16" font-weight="700" fill="${PALETTE.ink}">${escXml(title)}</text>`,
    subtitle
      ? `<text x="24" y="51" font-family="${FONT_SANS}" font-size="11.5" fill="${PALETTE.muted}">${escXml(subtitle)}</text>`
      : '',
    `<line x1="24" y1="${subtitle ? 62 : 44}" x2="776" y2="${subtitle ? 62 : 44}" stroke="${PALETTE.line}" stroke-width="1" />`,
  ].join('');

  const footerHtml = footer
    ? `<line x1="24" y1="${height - 28}" x2="776" y2="${height - 28}" stroke="${PALETTE.line}" stroke-width="1" /><text x="24" y="${height - 11}" font-family="${FONT_SANS}" font-size="10.5" fill="${PALETTE.faint}">${escXml(footer)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 ${height}"><title>${escXml(title)}</title><defs>${markers}</defs>${headerParts}${body}${footerHtml}</svg>`;
}

export function svgPanel(opts: {
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  tag?: string;
  tone?: SvgTone;
  dashed?: boolean;
}): string {
  const { x, y, w, h, title, tag, tone = 'neutral', dashed = false } = opts;
  const s = TONE_STYLES[tone];
  const dash = dashed ? ' stroke-dasharray="5 4"' : '';
  const parts = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.2"${dash} />`,
  ];
  if (title) {
    parts.push(
      `<text x="${x + 12}" y="${y + 20}" font-family="${FONT_SANS}" font-size="12" font-weight="700" fill="${s.title}">${escXml(title)}</text>`,
    );
  }
  if (tag) {
    const tagW = Math.min(w - 24, Math.max(46, estimateTextWidth(tag, 10) + 18));
    parts.push(
      `<rect x="${x + w - tagW - 10}" y="${y + 7}" width="${tagW}" height="18" rx="9" fill="${s.badgeBg}" />`,
      `<text x="${x + w - tagW / 2 - 10}" y="${y + 19.5}" text-anchor="middle" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="${s.badgeText}">${escXml(tag)}</text>`,
    );
  }
  return parts.join('');
}

export function svgBox(opts: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  lines?: string[];
  badge?: string;
  tone?: SvgTone;
  align?: 'left' | 'center';
  stripe?: boolean;
  titleSize?: number;
  bodySize?: number;
  monoTitle?: boolean;
}): string {
  const {
    x,
    y,
    w,
    h,
    title,
    lines = [],
    badge,
    tone = 'neutral',
    align = 'left',
    stripe = false,
    titleSize = 13,
    bodySize = 11.5,
    monoTitle = false,
  } = opts;
  const s = TONE_STYLES[tone];
  const parts: string[] = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.25" />`,
  ];
  if (stripe) {
    parts.push(`<rect x="${x}" y="${y + 4}" width="4" height="${h - 8}" rx="2" fill="${s.stripe}" />`);
  }

  const padLeft = stripe ? 14 : 12;
  const textX = align === 'center' ? x + w / 2 : x + padLeft;
  const anchor = align === 'center' ? ' text-anchor="middle"' : '';
  const lineGap = bodySize + 5;
  const hasLines = lines.length > 0;
  const topBlockH = (badge ? 20 : 0) + titleSize + (hasLines ? 6 + lines.length * lineGap : 0);
  const startY = y + Math.max(12, (h - topBlockH) / 2);

  let cursorY = startY;
  if (badge) {
    const bw = Math.min(w - 20, Math.max(48, estimateTextWidth(badge, 10) + 16));
    const bx = align === 'center' ? x + (w - bw) / 2 : x + padLeft;
    parts.push(
      `<rect x="${bx}" y="${cursorY - 2}" width="${bw}" height="17" rx="8.5" fill="${s.badgeBg}" />`,
      `<text x="${bx + bw / 2}" y="${cursorY + 10}" text-anchor="middle" font-family="${FONT_SANS}" font-size="10" font-weight="600" fill="${s.badgeText}">${escXml(badge)}</text>`,
    );
    cursorY += 20;
  }

  const titleFont = monoTitle ? FONT_MONO : FONT_SANS;
  parts.push(
    `<text x="${textX}" y="${cursorY + titleSize - 2}"${anchor} font-family="${titleFont}" font-size="${titleSize}" font-weight="700" fill="${s.title}">${escXml(title)}</text>`,
  );
  cursorY += titleSize + 7;

  for (const line of lines) {
    parts.push(
      `<text x="${textX}" y="${cursorY + bodySize - 2}"${anchor} font-family="${FONT_SANS}" font-size="${bodySize}" fill="${s.text}">${escXml(line)}</text>`,
    );
    cursorY += lineGap;
  }

  return parts.join('');
}

export function svgPill(opts: {
  x: number;
  y: number;
  w: number;
  h?: number;
  text: string;
  tone?: SvgTone;
  mono?: boolean;
}): string {
  const { x, y, w, h = 22, text, tone = 'warm', mono = false } = opts;
  const s = TONE_STYLES[tone];
  const font = mono ? FONT_MONO : FONT_SANS;
  return [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1" />`,
    `<text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="${font}" font-size="11" font-weight="600" fill="${s.title}">${escXml(text)}</text>`,
  ].join('');
}

export function svgArrow(opts: {
  prefix: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone?: 'ink' | 'muted' | 'accent' | 'teal' | 'blue' | 'ochre';
  dashed?: boolean;
  label?: string;
  labelDx?: number;
  labelDy?: number;
  width?: number;
}): string {
  const {
    prefix,
    x1,
    y1,
    x2,
    y2,
    tone = 'muted',
    dashed = false,
    label,
    labelDx = 0,
    labelDy = -6,
    width = 1.6,
  } = opts;
  const colorMap = {
    ink: PALETTE.ink,
    muted: PALETTE.muted,
    accent: PALETTE.accent,
    teal: PALETTE.teal,
    blue: PALETTE.blue,
    ochre: PALETTE.ochre,
  };
  const stroke = colorMap[tone];
  const dash = dashed ? ' stroke-dasharray="4 3"' : '';
  const parts = [
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}"${dash} marker-end="url(#${prefix}-arr-${tone})" />`,
  ];
  if (label) {
    const mx = (x1 + x2) / 2 + labelDx;
    const my = (y1 + y2) / 2 + labelDy;
    parts.push(
      `<text x="${mx}" y="${my}" text-anchor="middle" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="${stroke}">${escXml(label)}</text>`,
    );
  }
  return parts.join('');
}

export function svgPathArrow(opts: {
  prefix: string;
  d: string;
  tone?: 'ink' | 'muted' | 'accent' | 'teal' | 'blue' | 'ochre';
  dashed?: boolean;
  label?: string;
  lx?: number;
  ly?: number;
  width?: number;
}): string {
  const {
    prefix,
    d,
    tone = 'muted',
    dashed = false,
    label,
    lx,
    ly,
    width = 1.6,
  } = opts;
  const colorMap = {
    ink: PALETTE.ink,
    muted: PALETTE.muted,
    accent: PALETTE.accent,
    teal: PALETTE.teal,
    blue: PALETTE.blue,
    ochre: PALETTE.ochre,
  };
  const stroke = colorMap[tone];
  const dash = dashed ? ' stroke-dasharray="4 3"' : '';
  const parts = [
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"${dash} marker-end="url(#${prefix}-arr-${tone})" />`,
  ];
  if (label && lx !== undefined && ly !== undefined) {
    const padW = Math.max(36, estimateTextWidth(label, 10.5) + 12);
    parts.push(
      `<rect x="${lx - padW / 2}" y="${ly - 12}" width="${padW}" height="16" rx="4" fill="${PALETTE.bg}" />`,
      `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="${stroke}">${escXml(label)}</text>`,
    );
  }
  return parts.join('');
}

export function svgBarRow(opts: {
  x: number;
  y: number;
  labelW: number;
  barMaxW: number;
  label: string;
  sub?: string;
  value: number;
  max: number;
  display: string;
  tone?: 'accent' | 'teal' | 'blue' | 'ochre' | 'muted';
}): string {
  const { x, y, labelW, barMaxW, label, sub, value, max, display, tone = 'teal' } = opts;
  const barColors = {
    accent: PALETTE.accent,
    teal: PALETTE.teal,
    blue: PALETTE.blue,
    ochre: PALETTE.ochre,
    muted: PALETTE.strongLine,
  };
  const fill = barColors[tone];
  const barX = x + labelW;
  const barW = Math.max(8, Math.round((Math.min(value, max) / max) * barMaxW));
  return [
    `<text x="${x}" y="${y + 13}" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="${PALETTE.ink}">${escXml(label)}</text>`,
    sub ? `<text x="${x}" y="${y + 27}" font-family="${FONT_SANS}" font-size="10.5" fill="${PALETTE.faint}">${escXml(sub)}</text>` : '',
    `<rect x="${barX}" y="${y + 2}" width="${barMaxW}" height="18" rx="4" fill="${PALETTE.warm}" />`,
    `<rect x="${barX}" y="${y + 2}" width="${barW}" height="18" rx="4" fill="${fill}" />`,
    `<text x="${barX + barW + 8}" y="${y + 15}" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${fill}">${escXml(display)}</text>`,
  ].join('');
}

export function svgStep(opts: {
  x: number;
  y: number;
  w: number;
  h: number;
  num: string;
  title: string;
  lines: string[];
  tone?: SvgTone;
}): string {
  const { x, y, w, h, num, title, lines, tone = 'neutral' } = opts;
  const s = TONE_STYLES[tone];
  const parts = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.2" />`,
    `<circle cx="${x + 20}" cy="${y + 21}" r="11" fill="${s.stripe}" />`,
    `<text x="${x + 20}" y="${y + 25}" text-anchor="middle" font-family="${FONT_MONO}" font-size="11" font-weight="700" fill="#ffffff">${escXml(num)}</text>`,
    `<text x="${x + 38}" y="${y + 25}" font-family="${FONT_SANS}" font-size="12.5" font-weight="700" fill="${s.title}">${escXml(title)}</text>`,
  ];
  let cy = y + 45;
  for (const line of lines) {
    parts.push(`<text x="${x + 12}" y="${cy}" font-family="${FONT_SANS}" font-size="11" fill="${s.text}">${escXml(line)}</text>`);
    cy += 16;
  }
  return parts.join('');
}

export interface MatrixColumn {
  label: string;
  width: number;
  align?: 'left' | 'center';
}

export interface MatrixCell {
  text: string;
  tone?: SvgTone;
  bold?: boolean;
  mono?: boolean;
}

export function svgTable(opts: {
  x: number;
  y: number;
  cols: MatrixColumn[];
  rows: MatrixCell[][];
  headerH?: number;
  rowH?: number;
}): string {
  const { x, y, cols, rows, headerH = 30, rowH = 34 } = opts;
  const totalW = cols.reduce((acc, c) => acc + c.width, 0);
  const totalH = headerH + rows.length * rowH;
  const parts: string[] = [
    `<rect x="${x}" y="${y}" width="${totalW}" height="${totalH}" rx="7" fill="${PALETTE.surface}" stroke="${PALETTE.line}" stroke-width="1.2" />`,
    `<rect x="${x}" y="${y}" width="${totalW}" height="${headerH}" rx="7" fill="${PALETTE.warm}" />`,
    `<rect x="${x}" y="${y + headerH - 6}" width="${totalW}" height="6" fill="${PALETTE.warm}" />`,
    `<line x1="${x}" y1="${y + headerH}" x2="${x + totalW}" y2="${y + headerH}" stroke="${PALETTE.strongLine}" stroke-width="1" />`,
  ];

  let cx = x;
  for (const col of cols) {
    const tx = col.align === 'center' ? cx + col.width / 2 : cx + 10;
    const anchor = col.align === 'center' ? ' text-anchor="middle"' : '';
    parts.push(
      `<text x="${tx}" y="${y + headerH / 2 + 4}"${anchor} font-family="${FONT_SANS}" font-size="11.5" font-weight="700" fill="${PALETTE.ink}">${escXml(col.label)}</text>`,
    );
    cx += col.width;
  }

  rows.forEach((row, rIdx) => {
    const ry = y + headerH + rIdx * rowH;
    if (rIdx > 0) {
      parts.push(`<line x1="${x}" y1="${ry}" x2="${x + totalW}" y2="${ry}" stroke="${PALETTE.line}" stroke-width="1" />`);
    }
    let rx = x;
    row.forEach((cell, cIdx) => {
      const col = cols[cIdx];
      const tx = col.align === 'center' ? rx + col.width / 2 : rx + 10;
      const anchor = col.align === 'center' ? ' text-anchor="middle"' : '';
      const font = cell.mono ? FONT_MONO : FONT_SANS;
      if (cell.tone && cell.tone !== 'neutral') {
        const st = TONE_STYLES[cell.tone];
        const pillW = Math.min(col.width - 12, Math.max(46, estimateTextWidth(cell.text, 10.5) + 16));
        const px = col.align === 'center' ? rx + (col.width - pillW) / 2 : rx + 8;
        parts.push(
          `<rect x="${px}" y="${ry + (rowH - 20) / 2}" width="${pillW}" height="20" rx="10" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1" />`,
          `<text x="${px + pillW / 2}" y="${ry + rowH / 2 + 4}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${st.title}">${escXml(cell.text)}</text>`,
        );
      } else {
        const weight = cell.bold ? '600' : '400';
        const color = cell.bold ? PALETTE.ink : PALETTE.muted;
        parts.push(
          `<text x="${tx}" y="${ry + rowH / 2 + 4}"${anchor} font-family="${font}" font-size="11.5" font-weight="${weight}" fill="${color}">${escXml(cell.text)}</text>`,
        );
      }
      rx += col.width;
    });
  });

  return parts.join('');
}
