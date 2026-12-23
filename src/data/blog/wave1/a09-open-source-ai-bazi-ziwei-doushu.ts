import { bold, bookmark, code, diagram, doc, h2, p, quote, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const hardSoftArchSvg = svgCanvas({
  prefix: 'a09-arch',
  height: 344,
  title: '为什么不能直接让大模型排盘？「确定性排盘 + LLM 叙事」双层架构',
  subtitle: '大模型算干支历法、真太阳时与闰月天然高幻觉；工程落地必须把历法计算锁死在代码层',
  footer: '核心经验：真太阳时（经度修正）、1986–1991 中国夏令时、晚子时（23:00–24:00）与闰月换月是 4 个最高频排错点',
  body: [
    svgBox({
      x: 24,
      y: 92,
      w: 148,
      h: 92,
      tone: 'warm',
      align: 'center',
      title: '用户输入',
      lines: ['出生公历/农历', '出生地经纬度', '性别 + 提问主题'],
    }),
    svgArrow({ prefix: 'a09-arch', x1: 172, y1: 138, x2: 204, y2: 138, tone: 'ink' }),

    svgPanel({ x: 206, y: 74, w: 264, h: 162, title: '第 1 层：确定性代码排盘（0 幻觉）', tag: '硬计算', tone: 'teal' }),
    svgBox({ x: 220, y: 106, w: 236, h: 54, tone: 'neutral', bodySize: 10.5, title: '历法与时间修正', lines: ['true-solar-time + 夏令时 dst-cn', 'iztro / lunar-js 算四柱与十二宫'] }),
    svgBox({ x: 220, y: 170, w: 236, h: 54, tone: 'blue', bodySize: 10.5, title: '规则库与知识索引', lines: ['四化系统 (sihua.ts) · 格局判定', '检索古籍原文 / 离线 JSONL 盘库'] }),

    svgArrow({ prefix: 'a09-arch', x1: 470, y1: 138, x2: 504, y2: 138, tone: 'teal', label: '结构化 JSON', labelDy: -8 }),

    svgPanel({ x: 506, y: 74, w: 270, h: 162, title: '第 2 层：LLM 叙事与交叉核对', tag: '软推理', tone: 'accent' }),
    svgBox({ x: 520, y: 106, w: 242, h: 54, tone: 'neutral', title: '约束 Prompt / Skill 规则', lines: ['严禁模型自算星曜，只基于', '传入的 JSON 盘面做结构解读'] }),
    svgBox({ x: 520, y: 170, w: 242, h: 54, tone: 'ochre', title: '双体系交叉验证', lines: ['八字（时间干支）× 紫微（宫位星曜）', '对照输出矛盾点，避免单口胡说'] }),

    svgBox({
      x: 24,
      y: 254,
      w: 752,
      h: 52,
      tone: 'neutral',
      stripe: true,
      title: '实测差异：直接问 LLM 算 1990 年夏令时出生的日柱与命宫，错率极高；剥离到代码层后，排盘准确率 100% 可复现。',
    }),
  ].join(''),
});

const ziweiScopeSvg = svgCanvas({
  prefix: 'a09-scope',
  height: 344,
  title: 'Renhuai123/ziwei-doushu 开源资产规模与商用许可红线',
  subtitle: '21.6k★ 项目于 2026.12 推出最终版：代码、数据集与课堂笔记采用了三种不同的开源协议，切勿混用',
  footer: '状态核对（2026.12.23）：另一热门仓库 dzcmemory-web/bazi-ziwei-skill 当前在 GitHub 返回 HTTP 451 不可访问，建议直接基于活跃库开发',
  body: [
    svgBox({ x: 24, y: 76, w: 240, h: 74, tone: 'teal', align: 'center', badge: 'final-edition', title: '2.362 TB 原始 JSONL', lines: ['压缩后约 38.58 GB（含轻量版）'] }),
    svgBox({ x: 280, y: 76, w: 240, h: 74, tone: 'blue', align: 'center', badge: 'v4.0 结构化盘库', title: '674,976 盘 × 13 维', lines: ['共 877 万段解读 + 1–120 岁流年'] }),
    svgBox({ x: 536, y: 76, w: 240, h: 74, tone: 'ochre', align: 'center', badge: '课堂校订笔记', title: '26,289 条确定记录', lines: ['3 模型交叉校订 17 集录像/字幕'] }),

    svgTable({
      x: 24,
      y: 168,
      headerH: 28,
      rowH: 34,
      cols: [
        { label: '仓库资产模块', width: 210 },
        { label: '开源协议', width: 156, align: 'center' },
        { label: '可否商用', width: 112, align: 'center' },
        { label: '开发者使用注意点', width: 274 },
      ],
      rows: [
        [
          { text: 'TypeScript 排盘与算法代码', bold: true },
          { text: 'MIT License', tone: 'teal', mono: true },
          { text: '允许商用', tone: 'teal' },
          { text: '含真太阳时、夏令时、四化与格局判定源码' },
        ],
        [
          { text: '结构化命盘数据集 / 笔记', bold: true },
          { text: 'CC BY 4.0', tone: 'blue', mono: true },
          { text: '署名可商用', tone: 'blue' },
          { text: '需保留署名；可按甲子索引按需局部下载' },
        ],
        [
          { text: '倪师课堂原话引用片段', bold: true },
          { text: 'CC BY-NC-SA 4.0', tone: 'accent', mono: true },
          { text: '禁止商用', tone: 'accent' },
          { text: '仅限学习与非商业分享，商业产品务必剥离' },
        ],
        [
          { text: '线上生产 API / 商业 Prompt', bold: true },
          { text: '闭源保留', tone: 'warm' },
          { text: '不含在仓库', tone: 'warm' },
          { text: '仓库提供引擎与离线数据，在线服务需自建' },
        ],
      ],
    }),
  ].join(''),
});

export const a09OpenSourceZiwei: EditorialBlogInput = {
  id: 'a0900000-2026-4109-8000-000000000009',
  slug: '2026/open-source-ai-bazi-ziwei-doushu',
  publishedAt: '2026-12-23T10:02:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:02:00+08:00',
  title: '开源 AI 命理开发指南：「代码排盘 + LLM 解读」架构与 21k★ 紫微斗数引擎解析',
  summary: '两张图讲清垂直 AI 命理应用如何避免大模型历法幻觉，拆解 21.6k Star 开源项目 Renhuai123/ziwei-doushu 的排盘算法、最终版离线数据集与三重许可边界。',
  tags: ['AI', '项目'],
  doc: doc(
    p(
      '把传统文化排盘做成 AI 应用，新手踩的第一个大坑几乎一模一样：',
      bold('直接把出生日期丢给大模型让它算八字或紫微星盘'),
      '。结果要么算错闰月和日柱，要么漏掉 1986–1991 年中国夏令时与出生地真太阳时，导致整段分析从根上偏掉。真正靠谱的开源方案都遵循同一条工程铁律：',
      bold('硬计算交给确定性代码，软叙事才交给大模型'),
      '。',
    ),
    h2('核心架构：把确定性排盘和 LLM 叙事彻底分离'),
    diagram(hardSoftArchSvg, '图 1：「代码算盘 + 结构化 JSON + LLM 双体系解读」的标准工程分层'),
    h2('标杆仓库拆解：Renhuai123/ziwei-doushu（21.6k★）'),
    diagram(ziweiScopeSvg, '图 2：ziwei-doushu 最终版数据资产规模与 MIT / CC BY / CC BY-NC-SA 许可红线'),
    ul([
      [bold('技术栈干净易复用：'), '基于 TypeScript / Next.js，底层封装 ', code('iztro'), ' 与 ', code('lunar-javascript'), '，并补齐了 ', code('true-solar-time.ts'), '（真太阳时）、', code('dst-cn.ts'), '（中国夏令时）与 ', code('sihua.ts'), '（四化）等最容易写错的边界模块。'],
      [bold('按需查询离线盘库：'), '最终版全量 JSONL 原始达 2.362 TB（压缩后约 38.58 GB），不需要整包拉下来——先拉索引再按对应甲子分片检索即可。'],
      [bold('商业合规必看：'), '排盘代码是 MIT，但', bold('课堂原话片段采用 CC BY-NC-SA 4.0（禁止商用）'), '，二次开发做商业产品前务必把非商用语料彻底拆离。'],
    ]),
    quote('透明状态同步（2026.12.23 核对）：社区此前热传的另一个八字/紫微 Skill 仓库 dzcmemory-web/bazi-ziwei-skill 目前在 GitHub 返回 HTTP 451（访问受限）。如果你要给 Claude Code / Agent 写自己的排盘 Skill，建议直接复用上述“硬算 + 软解 + 双体系交叉验证”模式，并调用 iztro / lunar-javascript 或 Renhuai123/ziwei-doushu 的 MIT 源码。'),
    h2('活跃开源仓库与底层排盘库'),
    bookmark({
      url: 'https://github.com/Renhuai123/ziwei-doushu',
      title: 'Renhuai123/ziwei-doushu',
      description: '21.6k+ Star 开源紫微斗数排盘引擎，含完整真太阳时/夏令时/四化算法与最终版离线盘库索引。',
      tip: '做二次开发前先看 README 的「使用许可」一节，分清 MIT 代码与 NC 原话数据。',
      tags: '紫微斗数, TypeScript, MIT',
    }),
    bookmark({
      url: 'https://github.com/SylarLong/iztro',
      title: 'SylarLong/iztro',
      description: '轻量、零幻觉的开源紫微斗数排盘 JavaScript/TypeScript 核心库，适合直接封装为 Agent Tool。',
      tags: '排盘库, JS/TS',
    }),
    bookmark({
      url: 'https://github.com/6tail/lunar-javascript',
      title: '6tail/lunar-javascript',
      description: '无依赖的中国农历、节气、干支与八字计算工具库，AI 命理 Skill 必备确定性底座。',
      tags: '农历, 八字历法',
    }),
  ),
};
