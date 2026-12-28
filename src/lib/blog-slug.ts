import type { BlogNode } from './blog-content.ts';

export const BLOG_SLUG_SEGMENT_MIN = 2;
export const BLOG_SLUG_SEGMENT_MAX = 80;
export const BLOG_SLUG_SEGMENT_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const BLOG_SLUG_PATH_RE = /^20\d{2}\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const BLOG_PLACEHOLDER_SLUG_RE = /^20\d{2}\/post-[0-9a-f]{8}$/;

const RESERVED_SEGMENTS = new Set([
  'edit',
  'post',
  'media',
  'index',
  'new',
  'draft',
  'drafts',
  'rss',
  'feed',
  'sitemap',
]);

const ENGLISH_STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how',
  'in', 'into', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to',
  'with', 'your', 'our', 'my', 'we', 'you', 'they', 'about', 'what', 'why',
  'when', 'where', 'which', 'will', 'can', 'just', 'more', 'some', 'all',
  'www', 'http', 'https', 'com', 'org', 'net', 'io', 'cn', 'html', 'php',
]);

// Ordered from more specific phrases to shorter concepts so fallback translation
// produces concise, meaningful English slugs even when no LLM key is configured.
const ZH_TOPIC_GLOSSARY: readonly [string, string][] = [
  ['个人网站', 'personal-site'],
  ['独立开发', 'indie-dev'],
  ['独立个体', 'indie'],
  ['人工智能', 'ai'],
  ['大语言模型', 'llm'],
  ['大模型', 'llm'],
  ['智能体', 'agent'],
  ['提示词', 'prompt'],
  ['工作流', 'workflow'],
  ['知识库', 'knowledge-base'],
  ['藏宝图', 'treasure-map'],
  ['自由职业', 'freelance'],
  ['静态化', 'ssg'],
  ['静态生成', 'ssg'],
  ['搜索引擎', 'seo'],
  ['开源项目', 'open-source'],
  ['效率工具', 'productivity-tools'],
  ['有趣网站', 'fun-websites'],
  ['年度复盘', 'annual-review'],
  ['年度总结', 'annual-summary'],
  ['读书笔记', 'book-notes'],
  ['产品拆解', 'product-breakdown'],
  ['商业模式', 'business-model'],
  ['技术架构', 'architecture'],
  ['前端', 'frontend'],
  ['后端', 'backend'],
  ['数据库', 'database'],
  ['浏览器', 'browser'],
  ['命令行', 'cli'],
  ['自动化', 'automation'],
  ['开源', 'open-source'],
  ['部署', 'deploy'],
  ['迁移', 'migration'],
  ['重构', 'refactor'],
  ['优化', 'optimization'],
  ['架构', 'architecture'],
  ['设计', 'design'],
  ['交互', 'interaction'],
  ['体验', 'ux'],
  ['性能', 'performance'],
  ['安全', 'security'],
  ['隐私', 'privacy'],
  ['博客', 'blog'],
  ['日报', 'daily'],
  ['周报', 'weekly'],
  ['月报', 'monthly'],
  ['简报', 'briefing'],
  ['随笔', 'notes'],
  ['笔记', 'notes'],
  ['杂记', 'notes'],
  ['复盘', 'review'],
  ['总结', 'summary'],
  ['清单', 'list'],
  ['合集', 'collection'],
  ['精选', 'curated'],
  ['推荐', 'picks'],
  ['导航', 'directory'],
  ['网站', 'websites'],
  ['工具', 'tools'],
  ['插件', 'plugin'],
  ['扩展', 'extension'],
  ['应用', 'app'],
  ['软件', 'software'],
  ['产品', 'product'],
  ['项目', 'project'],
  ['创业', 'startup'],
  ['增长', 'growth'],
  ['赚钱', 'monetize'],
  ['变现', 'monetize'],
  ['定价', 'pricing'],
  ['福利', 'deals'],
  ['优惠', 'deals'],
  ['教程', 'guide'],
  ['指南', 'guide'],
  ['实践', 'practice'],
  ['方法', 'method'],
  ['技巧', 'tips'],
  ['经验', 'lessons'],
  ['思考', 'thoughts'],
  ['观察', 'observations'],
  ['观点', 'perspective'],
  ['记录', 'log'],
  ['日志', 'journal'],
  ['故事', 'story'],
  ['人物', 'people'],
  ['访谈', 'interview'],
  ['写作', 'writing'],
  ['阅读', 'reading'],
  ['书单', 'books'],
  ['读书', 'reading'],
  ['画板', 'diagram'],
  ['图表', 'diagram'],
  ['评论', 'comments'],
  ['搜索', 'search'],
  ['效率', 'productivity'],
  ['模型', 'model'],
  ['编程', 'coding'],
  ['代码', 'code'],
  ['数据', 'data'],
  ['算法', 'algorithm'],
  ['发布', 'launch'],
  ['上线', 'launch'],
  ['升级', 'upgrade'],
  ['版本', 'release'],
  ['年度', 'annual'],
  ['周末', 'weekend'],
  ['散步', 'walk'],
  ['旅行', 'travel'],
  ['跑步', 'running'],
  ['马拉松', 'marathon'],
  ['健身', 'fitness'],
  ['生活', 'life'],
  ['成长', 'growth'],
  ['工作', 'work'],
  ['远程', 'remote'],
  ['投资', 'invest'],
  ['摄影', 'photo'],
  ['音乐', 'music'],
  ['电影', 'movie'],
  ['播客', 'podcast'],
  ['视频', 'video'],
  ['有趣', 'fun'],
  ['好玩', 'fun'],
  ['好玩儿', 'fun'],
  ['第一版', 'v1'],
  ['新版', 'v2'],
  ['轻松', 'light'],
];

export function beijingYearMonth(value?: string | Date | null): { year: string; month: string } {
  const date = value instanceof Date ? value : value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(safeDate);
  const year = parts.find((part) => part.type === 'year')?.value ?? String(safeDate.getUTCFullYear());
  const month = parts.find((part) => part.type === 'month')?.value ?? String(safeDate.getUTCMonth() + 1).padStart(2, '0');
  return { year, month };
}

export function placeholderBlogSlugSegment(id: string): string {
  const prefix = id.replace(/[^0-9a-f]/gi, '').slice(0, 8).toLowerCase() || 'article';
  return `post-${prefix}`;
}

export function placeholderBlogSlug(id: string, publishedAt?: string | Date | null): string {
  const { year } = beijingYearMonth(publishedAt);
  return `${year}/${placeholderBlogSlugSegment(id)}`;
}

export function isValidBlogSlugSegment(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= BLOG_SLUG_SEGMENT_MIN &&
    value.length <= BLOG_SLUG_SEGMENT_MAX &&
    BLOG_SLUG_SEGMENT_RE.test(value)
  );
}

export function isValidBlogSlugPath(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const slash = value.indexOf('/');
  if (slash !== 4) return false;
  const segment = value.slice(5);
  return BLOG_SLUG_PATH_RE.test(value) && isValidBlogSlugSegment(segment);
}

export function isPlaceholderBlogSlug(value: unknown): boolean {
  return typeof value === 'string' && BLOG_PLACEHOLDER_SLUG_RE.test(value);
}

export function splitBlogSlug(slugPath: string): { year: string; slug: string } | null {
  if (!isValidBlogSlugPath(slugPath)) return null;
  return { year: slugPath.slice(0, 4), slug: slugPath.slice(5) };
}

export function blogPostPath(slugPath: string): string {
  return `/blog/${slugPath}`;
}

export function stripBlogSlugYear(raw: string): string {
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, '').replace(/^blog\//i, '');
  const match = trimmed.match(/^20\d{2}\/(.+)$/);
  return match ? match[1] : trimmed;
}

export function normalizeBlogSlugSegment(raw: string, maxLength = 56): string {
  const stripped = stripBlogSlugYear(raw);
  const ascii = stripped
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  if (!ascii) return '';

  let clipped = ascii;
  if (clipped.length > maxLength) {
    const cut = clipped.slice(0, maxLength);
    const lastDash = cut.lastIndexOf('-');
    clipped = (lastDash >= 8 ? cut.slice(0, lastDash) : cut).replace(/-+$/g, '');
  }
  if (clipped.length < BLOG_SLUG_SEGMENT_MIN) return '';
  if (RESERVED_SEGMENTS.has(clipped)) return `${clipped}-post`;
  return clipped;
}

export function extractBlogPlainText(doc: BlogNode | null | undefined, maxChars = 1600): string {
  if (!doc) return '';
  const parts: string[] = [];
  let length = 0;

  function push(raw: unknown) {
    if (length >= maxChars || typeof raw !== 'string') return;
    const cleaned = raw.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    parts.push(cleaned);
    length += cleaned.length + 1;
  }

  function visit(node: BlogNode) {
    if (length >= maxChars) return;
    if (node.type === 'text') {
      push(node.text);
      return;
    }
    if (node.type === 'blogMedia') {
      push(node.attrs?.alt);
      return;
    }
    if (node.type === 'blogImage') {
      push(node.attrs?.alt);
      push(node.attrs?.caption);
      return;
    }
    if (node.type === 'blogTable') {
      push(node.attrs?.caption);
      try {
        const headers = JSON.parse(String(node.attrs?.headers ?? '[]'));
        const rows = JSON.parse(String(node.attrs?.rows ?? '[]'));
        if (Array.isArray(headers)) headers.forEach(push);
        if (Array.isArray(rows)) {
          for (const row of rows) {
            if (Array.isArray(row)) row.forEach((cell) => push(String(cell ?? '').replace(/\*\*|`/g, '')));
          }
        }
      } catch {
        // Ignore malformed serialized table attrs during fallback text extraction.
      }
      return;
    }
    if (node.type === 'blogCopyTable') {
      push(node.attrs?.note);
      try {
        const rows = JSON.parse(String(node.attrs?.rows ?? '[]'));
        if (Array.isArray(rows)) {
          for (const row of rows) {
            push(row?.label);
            push(row?.sub);
            push(row?.value);
            push(row?.tip);
          }
        }
      } catch {
        // Ignore malformed serialized copy table attrs.
      }
      return;
    }
    if (node.type === 'blogDiagram') {
      push(node.attrs?.caption);
      return;
    }
    if (node.type === 'blogBookmark') {
      push(node.attrs?.title);
      push(node.attrs?.description);
      push(node.attrs?.tip);
      return;
    }
    if (node.type === 'blogCopyTable') {
      try {
        const rows = JSON.parse(String(node.attrs?.rows ?? '[]'));
        if (Array.isArray(rows)) {
          for (const row of rows) {
            push(row?.label);
            push(row?.sub);
            push(row?.value);
            push(row?.tip);
          }
        }
      } catch {
        // Ignore malformed rows in plain-text fallback
      }
      push(node.attrs?.note);
      return;
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        visit(child);
        if (length >= maxChars) break;
      }
    }
  }

  visit(doc);
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

function collectTokensFromText(text: string): string[] {
  const hits: { index: number; token: string }[] = [];

  for (const [zh, en] of ZH_TOPIC_GLOSSARY) {
    const idx = text.indexOf(zh);
    if (idx >= 0) hits.push({ index: idx, token: en });
  }

  for (const match of text.matchAll(/[a-zA-Z][a-zA-Z0-9.+-]{1,24}/g)) {
    const cleaned = match[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!cleaned || cleaned.length < 2 || ENGLISH_STOP_WORDS.has(cleaned)) continue;
    hits.push({ index: match.index ?? 0, token: cleaned });
  }

  hits.sort((a, b) => a.index - b.index);
  const words: string[] = [];
  const seen = new Set<string>();
  for (const { token } of hits) {
    for (const part of token.split('-')) {
      if (!part || seen.has(part)) continue;
      seen.add(part);
      words.push(part);
    }
  }
  return words;
}

export interface BlogSlugSourceInput {
  id?: string;
  title?: string;
  summary?: string;
  tags?: string[];
  doc?: BlogNode | null;
}

export function deriveFallbackSlugSegment(input: BlogSlugSourceInput): string {
  const sources = [
    input.title ?? '',
    input.summary ?? '',
    (input.tags ?? []).join(' '),
    extractBlogPlainText(input.doc, 600),
  ];

  const chosen: string[] = [];
  const seen = new Set<string>();
  for (const source of sources) {
    for (const token of collectTokensFromText(source)) {
      if (seen.has(token)) continue;
      seen.add(token);
      chosen.push(token);
      if (chosen.length >= 5) break;
    }
    if (chosen.length >= 4) break;
  }

  const candidate = normalizeBlogSlugSegment(chosen.join('-'), 48);
  if (candidate) return candidate;
  if (input.id) return placeholderBlogSlugSegment(input.id);
  return 'blog-post';
}

export function resolveUniqueBlogSlug(
  year: string,
  baseSegment: string,
  month: string,
  existingSlugs: Iterable<string>,
): string {
  const taken = new Set(Array.from(existingSlugs, (s) => s.toLowerCase()));
  const cleanBase = normalizeBlogSlugSegment(baseSegment, 64) || 'post';
  const safeYear = /^20\d{2}$/.test(year) ? year : beijingYearMonth().year;
  const safeMonth = /^(?:0[1-9]|1[0-2])$/.test(month) ? month : beijingYearMonth().month;

  const primary = `${safeYear}/${cleanBase}`;
  if (!taken.has(primary)) return primary;

  const withMonth = `${safeYear}/${normalizeBlogSlugSegment(`${cleanBase}-${safeMonth}`, 72)}`;
  if (!taken.has(withMonth)) return withMonth;

  for (let suffix = 2; suffix <= 999; suffix++) {
    const next = `${safeYear}/${normalizeBlogSlugSegment(`${cleanBase}-${suffix}`, 76)}`;
    if (!taken.has(next)) return next;
  }

  return `${safeYear}/${normalizeBlogSlugSegment(`${cleanBase}-${Date.now().toString(36)}`, 78)}`;
}

type EnvLookup = (name: string) => string | undefined;

interface LlmConfig {
  url: string;
  key: string;
  model: string;
}

function resolveSlugLlmConfig(env: EnvLookup): LlmConfig | null {
  const customUrl = env('BLOG_SLUG_LLM_URL')?.trim();
  const customKey = env('BLOG_SLUG_LLM_KEY')?.trim();
  if (customUrl && customKey) {
    return {
      url: customUrl,
      key: customKey,
      model: env('BLOG_SLUG_LLM_MODEL')?.trim() || 'gpt-4o-mini',
    };
  }
  const deepseekKey = env('DEEPSEEK_API_KEY')?.trim();
  if (deepseekKey) {
    return {
      url: env('DEEPSEEK_API_URL')?.trim() || 'https://api.deepseek.com/chat/completions',
      key: deepseekKey,
      model: env('BLOG_SLUG_LLM_MODEL')?.trim() || 'deepseek-chat',
    };
  }
  const openaiKey = env('OPENAI_API_KEY')?.trim();
  if (openaiKey) {
    return {
      url: env('OPENAI_API_URL')?.trim() || 'https://api.openai.com/v1/chat/completions',
      key: openaiKey,
      model: env('BLOG_SLUG_LLM_MODEL')?.trim() || 'gpt-4o-mini',
    };
  }
  const ghModelsToken = env('GH_MODELS_TOKEN')?.trim();
  if (ghModelsToken) {
    return {
      url: 'https://models.inference.ai.azure.com/chat/completions',
      key: ghModelsToken,
      model: env('BLOG_SLUG_LLM_MODEL')?.trim() || 'gpt-4o-mini',
    };
  }
  return null;
}

export async function translateBlogSlugWithLlm(
  input: BlogSlugSourceInput,
  env: EnvLookup,
  fetcher: typeof fetch = fetch,
): Promise<{ segment: string; source: 'llm' | 'fallback' }> {
  const config = resolveSlugLlmConfig(env);
  const title = (input.title ?? '').trim();
  const summary = (input.summary ?? '').trim();
  const tags = (input.tags ?? []).filter(Boolean).join(', ');
  const excerpt = extractBlogPlainText(input.doc, 800);

  if (config && (title || summary || excerpt)) {
    const promptLines = [
      title ? `Title: ${title}` : '',
      summary ? `Summary: ${summary}` : '',
      tags ? `Tags: ${tags}` : '',
      excerpt ? `Excerpt: ${excerpt}` : '',
    ].filter(Boolean);

    try {
      const response = await fetcher(config.url, {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.key}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0.2,
          max_tokens: 32,
          messages: [
            {
              role: 'system',
              content:
                'Generate one short, clean, SEO-friendly English URL slug (2 to 5 lowercase words separated by hyphens, ASCII a-z and 0-9 only) summarizing the article content. Do not include a year, slash, quotes, or explanation. Reply with the slug only.',
            },
            {
              role: 'user',
              content: promptLines.join('\n'),
            },
          ],
        }),
      });
      if (response.ok) {
        const data = await response.json();
        const raw = String(data?.choices?.[0]?.message?.content ?? '').trim().split(/\r?\n/)[0] ?? '';
        const cleaned = normalizeBlogSlugSegment(raw, 48);
        if (cleaned) return { segment: cleaned, source: 'llm' };
      }
    } catch {
      // Fall back to deterministic topic translation so publishing is never blocked.
    }
  }

  return { segment: deriveFallbackSlugSegment(input), source: 'fallback' };
}
