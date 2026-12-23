import { bold, bookmark, code, codeBlock, diagram, doc, h2, p, quote, ul } from '../doc-kit.ts';
import { svgArrow, svgBarRow, svgBox, svgCanvas, svgPanel, svgPathArrow } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const acpProxyLoopSvg = svgCanvas({
  prefix: 'a05-loop',
  height: 334,
  title: 'Billion-Context 核心机制：透明代理 + 模型自驱可逆折叠',
  subtitle: '不是粗暴截断，也不是外挂 RAG；acp-kernel 注入 4 个工具，让模型按需压缩并随时无损展开',
  footer: '兼容 20+ 编程代理：Claude Code / Codex / OpenCode / pi / Gemini CLI / Aider / Zed / Qwen / Kimi 等',
  body: [
    svgBox({
      x: 24,
      y: 96,
      w: 146,
      h: 88,
      tone: 'warm',
      align: 'center',
      title: '你的 Coding Agent',
      lines: ['Claude Code / Codex', 'bili <cli> 一键启动', '或改 /bili/ URL'],
    }),
    svgArrow({ prefix: 'a05-loop', x1: 170, y1: 140, x2: 208, y2: 140, tone: 'ink', label: '流式请求', labelDy: -8 }),

    svgPanel({ x: 210, y: 74, w: 348, h: 162, title: '本地透明代理（billion-context / acp-kernel）', tag: '核心', tone: 'teal' }),
    svgBox({ x: 224, y: 106, w: 152, h: 52, tone: 'neutral', bodySize: 10.5, title: '1. compress', lines: ['旧历史增量折叠摘要'] }),
    svgBox({ x: 390, y: 106, w: 154, h: 52, tone: 'neutral', bodySize: 10.5, title: '2. decompress', lines: ['缺细节时无损展开'] }),
    svgBox({ x: 224, y: 168, w: 152, h: 52, tone: 'neutral', bodySize: 10.5, title: '3. search_context', lines: ['跨折叠历史精确检索'] }),
    svgBox({ x: 390, y: 168, w: 154, h: 52, tone: 'neutral', bodySize: 10.5, title: '4. acp_status', lines: ['监控窗口与缓存命中'] }),

    svgArrow({ prefix: 'a05-loop', x1: 558, y1: 140, x2: 598, y2: 140, tone: 'teal', label: '稳定前缀', labelDy: -8 }),

    svgBox({
      x: 600,
      y: 96,
      w: 176,
      h: 88,
      tone: 'blue',
      align: 'center',
      title: '上游 LLM API',
      lines: ['Anthropic / OpenAI', 'Prompt Cache 命中', '维持 95%–97%'],
    }),

    svgPathArrow({
      prefix: 'a05-loop',
      d: 'M 688 184 L 688 268 L 97 268 L 97 186',
      tone: 'ochre',
      dashed: true,
      label: '仅追加少量折叠指针，避免推翻前缀缓存（额外压缩开销 ≤ 2%）',
      lx: 392,
      ly: 263,
    }),
  ].join(''),
});

const cacheEconomicsSvg = svgCanvas({
  prefix: 'a05-eco',
  height: 332,
  title: '为什么「前缀缓存命中率」决定成败？实测数据与排错顺序',
  subtitle: '传统整段重写摘要会瞬间打穿 Prompt Cache 导致费用反涨；acp-kernel 通过增量折叠守住 95%–97% 命中率',
  footer: '纵向实测（官方数据）：4.5 个月 · 174,327 次调用 · 187.6 亿输入 Token · 204.8K 窗口零溢出',
  body: [
    svgPanel({ x: 24, y: 74, w: 468, h: 170, title: '核心指标对比（100K 窗口长会话）', tag: '基准实测', tone: 'neutral' }),
    svgBarRow({
      x: 38,
      y: 108,
      labelW: 150,
      barMaxW: 210,
      label: '前缀缓存命中率',
      sub: '增量折叠不破坏前序 KV',
      value: 96,
      max: 100,
      display: '95–97%',
      tone: 'teal',
    }),
    svgBarRow({
      x: 38,
      y: 154,
      labelW: 150,
      barMaxW: 210,
      label: '100K 窗口有效压缩比',
      sub: '单会话可跨月持续开发',
      value: 82,
      max: 100,
      display: '~5× 省 Token',
      tone: 'blue',
    }),
    svgBarRow({
      x: 38,
      y: 200,
      labelW: 150,
      barMaxW: 210,
      label: 'LongMemEval-S 增益',
      sub: '对比最强 RAG 检索基线',
      value: 66,
      max: 100,
      display: '+16.6%',
      tone: 'accent',
    }),

    svgPanel({ x: 508, y: 74, w: 268, h: 170, title: '命中率掉到 95% 以下怎么查？', tag: '排错顺序', tone: 'ochre' }),
    svgBox({ x: 522, y: 104, w: 240, h: 38, tone: 'neutral', titleSize: 11.5, title: '① 先查上游 Cache TTL 过期', lines: ['停顿超过 5 分钟属正常过期'] }),
    svgBox({ x: 522, y: 148, w: 240, h: 38, tone: 'neutral', titleSize: 11.5, title: '② 再查是否中途切换了模型', lines: ['换模型会重建整段 KV 缓存'] }),
    svgBox({ x: 522, y: 192, w: 240, h: 38, tone: 'accent', titleSize: 11.5, title: '③ 最后才是代理或工具 Bug', lines: ['用 bili status 核对缓存日志'] }),

    svgBox({
      x: 24,
      y: 256,
      w: 752,
      h: 40,
      tone: 'warm',
      titleSize: 11.5,
      title: '何时适合用？超长单会话重构、跨天多模块 Debug；若只是 10 分钟一次性小脚本，原生客户端已足够。',
    }),
  ].join(''),
});

export const a05BillionContext: EditorialBlogInput = {
  id: 'a0500000-2026-4105-8000-000000000005',
  slug: '2026/billion-context-llm-compression',
  publishedAt: '2026-12-23T10:06:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:06:00+08:00',
  title: 'Billion-Context 原理解析：让 100K 窗口扛住跨月长会话的上下文压缩代理',
  summary: '两张图讲清 9.6k Star 项目 billion-context 如何通过透明代理与 4 个可逆折叠工具，在不打穿 Prompt Cache（95%–97% 命中率）的前提下把长会话 Token 压缩约 5 倍。',
  tags: ['AI', '项目'],
  doc: doc(
    p(
      '用 Claude Code 或 Codex 做连续多天的大项目时，最让人头疼的往往不是模型不够聪明，而是',
      bold('上下文一胀大就触发自动整段摘要（compaction）——摘要丢掉关键行号不说，还顺手把昂贵的 Prompt Cache 全部打穿'),
      '。',
      bold('billion-context'),
      '（9.6k+ Stars，',
      code('v0.1.219'),
      '）提出了一个反直觉但极有效的思路：',
      bold('把上下文管理做成模型自己可调用的 4 个可逆工具'),
      '。',
    ),
    h2('原理一图看懂：4 个工具 + 增量可逆折叠'),
    diagram(acpProxyLoopSvg, '图 1：billion-context 透明代理拦截流式请求并注入 4 个上下文管理工具'),
    quote('核心差异：传统压缩是“失忆式改写”，写完就回不去；billion-context 是“可逆折叠”，发现细节遗漏时模型可以调用 decompress 或 search_context 把原段翻出来。'),
    h2('为什么不打穿 Prompt Cache？实测与排错'),
    diagram(cacheEconomicsSvg, '图 2：acp-kernel 前缀缓存经济学、官方 4.5 个月实测数据与命中率下降排错顺序'),
    h2('1 分钟安装与三种接入方式'),
    codeBlock(
      `# 全局安装（推荐放到 ~/.local 避免 sudo）
npm install -g billion-context --prefix=~/.local

# 方式 A：直接通过启动器包裹现有 CLI（支持 20+ 工具）
bili claude
bili codex
bili gemini

# 方式 B：原生插件安装（pi / opencode / dsh / kimi 等）
bili plugin install opencode`,
      'bash',
    ),
    ul([
      [bold('方式 C（通用代理 URL）：'), '任何支持自定义 Base URL 的 OpenAI / Anthropic 客户端，把地址加上 ', code('/bili/'), ' 前缀即可透明接入。'],
      [bold('适用边界：'), '如果你只做短平快的单次问答，无需引入代理；真正能回本的场景是', bold('持续数天、跨几十个文件的深度重构与长记忆 Agent 任务'), '。'],
    ]),
    h2('官方仓库'),
    bookmark({
      url: 'https://github.com/ranxianglei/billion-context',
      title: 'ranxianglei/billion-context',
      description: '基于 acp-kernel 的透明上下文压缩代理，支持 Claude Code、Codex、OpenCode、Gemini CLI 等 20+ 编程代理。',
      tip: '接入后先观察几轮会话的缓存命中率（正常应稳定在 95%–97%）。',
      tags: 'Context Compression, Agent, Prompt Cache',
    }),
  ),
};
