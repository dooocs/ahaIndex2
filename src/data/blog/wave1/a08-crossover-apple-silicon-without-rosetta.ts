import { bold, bookmark, diagram, doc, h2, p, quote, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const crossoverStackSvg = svgCanvas({
  prefix: 'a08-stack',
  height: 356,
  title: '告别 Rosetta 2：CrossOver 原生 ARM64 新旧翻译栈对比',
  subtitle: 'Apple 将在 macOS 28（2027）大范围停用 Rosetta 2；CodeWeavers 用 4 年上游 Wine 工程铺出无 Rosetta 路线',
  footer: '时间线：Wine 8 PE/WoW64 → Wine 9 ARM → Wine 10 ARM64EC → 2026.7 macOS ARM64 Preview → 2027 初 CrossOver 27 正式版',
  body: [
    svgPanel({ x: 24, y: 74, w: 356, h: 178, title: '旧链路：依赖 Rosetta 2（将随 macOS 28 谢幕）', tag: '全进程转译', tone: 'ochre' }),
    svgBox({ x: 40, y: 108, w: 324, h: 42, tone: 'neutral', align: 'center', titleSize: 12, title: 'Win x86/x64 应用 + 整套 x86_64 Wine' }),
    svgArrow({ prefix: 'a08-stack', x1: 202, y1: 150, x2: 202, y2: 170, tone: 'ochre' }),
    svgBox({ x: 40, y: 172, w: 324, h: 36, tone: 'accent', align: 'center', titleSize: 12, title: 'Rosetta 2 整包转译（macOS 27 及以前）' }),
    svgArrow({ prefix: 'a08-stack', x1: 202, y1: 208, x2: 202, y2: 224, tone: 'muted' }),
    svgBox({ x: 40, y: 224, w: 324, h: 20, tone: 'warm', align: 'center', titleSize: 11, title: 'Apple Silicon + Metal' }),

    svgArrow({ prefix: 'a08-stack', x1: 380, y1: 162, x2: 416, y2: 162, tone: 'teal', width: 2, label: '升级', labelDy: -8 }),

    svgPanel({ x: 418, y: 74, w: 358, h: 178, title: '新链路：原生 ARM64 Wine + FEX（零 Rosetta）', tag: 'macOS 26.5+', tone: 'teal' }),
    svgBox({ x: 434, y: 108, w: 154, h: 52, tone: 'neutral', align: 'center', title: 'Win x86/x64 指令', lines: ['由定制 macOS 版', 'FEX 局部翻译'] }),
    svgBox({ x: 604, y: 108, w: 156, h: 52, tone: 'teal', align: 'center', title: 'Wine ARM64EC 宿主', lines: ['系统调用与框架', '原生跑在 ARM64'] }),
    svgArrow({ prefix: 'a08-stack', x1: 511, y1: 160, x2: 511, y2: 180, tone: 'teal' }),
    svgArrow({ prefix: 'a08-stack', x1: 682, y1: 160, x2: 682, y2: 180, tone: 'teal' }),
    svgBox({ x: 434, y: 182, w: 326, h: 54, tone: 'blue', align: 'center', titleSize: 12, title: '原生 ARM64 图形：DXMT + D3DMetal', lines: ['DX10/11/12 直连 Metal，告别 Rosetta 2'] }),

    svgBox({
      x: 24,
      y: 266,
      w: 752,
      h: 48,
      tone: 'accent',
      stripe: true,
      title: '架构变化硬提醒：纯 32 位容器（32-bit Bottle）已停止维护',
      lines: ['• 老的 32 位 Windows 软件统一迁入 64 位 WoW64 容器运行；2026 下半年 Preview 已逐步补齐容器迁移与 D3DMetal。'],
    }),
  ].join(''),
});

const macWindowsMatrixSvg = svgCanvas({
  prefix: 'a08-cmp',
  height: 332,
  title: 'Mac 跑 Windows 软件四大方案怎么选？（2026 年底实况）',
  subtitle: '按你的真实用途分流：玩 Steam 大作看 CrossOver，跑财务/网银/强兼容办公还是虚拟机最省心',
  footer: '提示：带内核级反作弊（如 Valorant / 部分网游）的 Windows 游戏，目前所有转译与虚拟化方案均不稳定',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 40,
      cols: [
        { label: '方案', width: 142 },
        { label: '原理 / 资源占用', width: 156, align: 'center' },
        { label: '最适合场景', width: 214 },
        { label: '主要短板', width: 240 },
      ],
      rows: [
        [
          { text: 'CrossOver (ARM64)', bold: true },
          { text: 'Wine+FEX · 极省内存', tone: 'teal' },
          { text: 'Steam 游戏、轻量 Win 软件' },
          { text: '商业付费；ARM64 路径仍在完善' },
        ],
        [
          { text: 'Parallels Desktop', bold: true },
          { text: 'Win11 ARM 虚拟机', tone: 'blue' },
          { text: '网银 U 盾、Office 宏、财务软件' },
          { text: '常驻吃内存（建议 ≥24G）+ 订阅' },
        ],
        [
          { text: 'VMware / UTM', bold: true },
          { text: '免费虚拟机', tone: 'warm' },
          { text: '偶尔测软件、零预算方案' },
          { text: '3D 性能弱，融合体验不如 PD' },
        ],
        [
          { text: 'Whisky / 原生 Wine', bold: true },
          { text: '社区免费封装', tone: 'ochre' },
          { text: '极客折腾老游戏与单工具' },
          { text: '上游滞后，新系统兼容需自修' },
        ],
      ],
    }),
  ].join(''),
});

export const a08CrossoverArm64: EditorialBlogInput = {
  id: 'a0800000-2026-4108-8000-000000000008',
  slug: '2026/crossover-apple-silicon-without-rosetta',
  publishedAt: '2026-12-23T10:03:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:03:00+08:00',
  title: 'CrossOver 摆脱 Rosetta 2 原生跑在 Apple Silicon 上：Mac 运行 Windows 软件指南',
  summary: '两张图讲清苹果 macOS 28 退场 Rosetta 2 之后，CrossOver 如何用原生 ARM64 Wine + 定制 FEX + DXMT 接棒，以及四大 Mac 跑 Windows 方案的取舍。',
  tags: ['清单', '随笔'],
  doc: doc(
    p(
      '苹果已经明确节奏：',
      bold('macOS 27（Golden Gate）是最后一个完整支持 Rosetta 2 的版本，macOS 28（2027 年）将大范围移除 Rosetta 2'),
      '。过去几年，Apple Silicon 上几乎所有基于 Wine 的工具都靠 Rosetta 2 托底，这曾让 Mac 玩家非常焦虑。2026 年 7 月起，CodeWeavers 正式放出',
      bold('原生 ARM64 CrossOver Preview'),
      '，给出了一条彻底摆脱 Rosetta 2 的技术路线。',
    ),
    h2('技术路线一图看懂：Wine ARM64EC + FEX 接棒'),
    diagram(crossoverStackSvg, '图 1：CrossOver 从 Rosetta 2 整包转译切换为原生 ARM64 Wine + FEX + DXMT/D3DMetal'),
    quote('关键升级不是“再套一层模拟器”，而是让 Wine 宿主、系统框架与 Metal 图形翻译（DXMT）全部原生跑在 Apple Silicon ARM64 上，只把 Windows x86/x64 业务指令交给开源用户态翻译器 FEX。'),
    ul([
      [bold('系统要求：'), '新 ARM64 路径需要 ', bold('macOS 26.5 及以上'), '，将在 2027 年初随 ', bold('CrossOver 27'), ' 正式版全面落地。'],
      [bold('老容器注意：'), '纯 32 位容器（32-bit bottles）已停止支持，32 位老程序统一在 64 位 WoW64 容器中运行，升级前建议备份重要容器数据。'],
    ]),
    h2('Mac 跑 Windows 软件，四种主流方案怎么选？'),
    diagram(macWindowsMatrixSvg, '图 2：CrossOver、Parallels Desktop、VMware Fusion/UTM 与社区 Wine 的选型对比'),
    h2('官方技术博客与参考'),
    bookmark({
      url: 'https://www.codeweavers.com/blog/mjohnson/2026/7/31/crossover-preview-the-right-to-bear-arm64-on-mac',
      title: 'CodeWeavers 官方博客：CrossOver Preview ARM64 on Mac',
      description: '详解 4 年 Wine ARM64EC 演进史、macOS 版 FEX 移植、DXMT 原生编译与 macOS 26.5+ 路线图。',
      tags: 'CrossOver, ARM64, FEX',
    }),
    bookmark({
      url: 'https://www.codeweavers.com/crossover',
      title: 'CrossOver 官网与兼容性数据库',
      description: '购买前可先在官方数据库搜索目标游戏或软件的星级兼容报告。',
      tip: '支持 14 天免费试用，确认想跑的软件无报错再下单。',
      tags: 'Mac, Windows 兼容层',
    }),
  ),
};
