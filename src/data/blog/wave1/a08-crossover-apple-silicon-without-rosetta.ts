import { AFFILIATE_LINKS } from '../../../config/affiliates.ts';
import { bold, bookmark, code, codeBlock, diagram, doc, h2, h3, italic, ol, p, quote, sponsoredLink, table, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const crossoverStackSvg = svgCanvas({
  prefix: 'a08-stack',
  height: 356,
  title: '告别 Rosetta 2：CrossOver 原生 ARM64 新旧翻译栈对比',
  subtitle: 'Apple 将在 macOS 28（2027）大范围停用 Rosetta 2；CodeWeavers 用 4 年上游 Wine 工程铺出无 Rosetta 路线',
  footer: '时间线：Wine 8 PE/WoW64 → Wine 9 ARM → Wine 10 ARM64EC → 2026.7 macOS ARM64 Preview → 2027 初 CrossOver 27 正式版',
  body: [
    svgPanel({ x: 24, y: 74, w: 356, h: 178, title: '旧链路：依赖 Rosetta 2（macOS 28 停用）', tag: '全进程转译', tone: 'ochre' }),
    svgBox({ x: 40, y: 108, w: 324, h: 42, tone: 'neutral', align: 'center', titleSize: 12, title: 'Win x86/x64 应用 + 整套 x86_64 Wine' }),
    svgArrow({ prefix: 'a08-stack', x1: 202, y1: 150, x2: 202, y2: 170, tone: 'ochre' }),
    svgBox({ x: 40, y: 172, w: 324, h: 36, tone: 'accent', align: 'center', titleSize: 12, title: 'Rosetta 2 整包转译（macOS 27 及以前）' }),
    svgArrow({ prefix: 'a08-stack', x1: 202, y1: 208, x2: 202, y2: 224, tone: 'muted' }),
    svgBox({ x: 40, y: 224, w: 324, h: 20, tone: 'warm', align: 'center', titleSize: 11, title: 'Apple Silicon + Metal' }),

    svgArrow({ prefix: 'a08-stack', x1: 380, y1: 162, x2: 416, y2: 162, tone: 'teal', width: 2, label: '升级', labelDy: -8 }),

    svgPanel({ x: 418, y: 74, w: 358, h: 178, title: '新链路：原生 ARM64 Wine + FEX', tag: 'macOS 26.5+', tone: 'teal' }),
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
      lines: ['• 老的 32 位 Windows 软件统一迁入 64 位 WoW64 容器运行；升级 CrossOver 27 前务必先备份容器。'],
    }),
  ].join(''),
});

const macWindowsDecisionSvg = svgCanvas({
  prefix: 'a08-cmp',
  height: 312,
  title: '30 秒选型分流：不同场景该走 CrossOver 还是虚拟机？',
  subtitle: '先按你的核心任务与内存余量做决策，详细参数与费用见下方对照表',
  footer: '避坑底线：带内核级反作弊的网游（如 Valorant）在所有转译与虚拟机方案下均不稳，切勿为此付费',
  body: [
    svgBox({
      x: 24,
      y: 78,
      w: 238,
      h: 118,
      tone: 'teal',
      stripe: true,
      badge: '8–16GB 友好',
      title: 'Steam 单机与轻量 Win 工具',
      lines: ['首选 CrossOver（先测 14 天）', '• 无需装整套 Windows', '• 长期跨大版本看官网 Life', '• 国内图省心看中文站 ¥199'],
    }),
    svgBox({
      x: 281,
      y: 78,
      w: 238,
      h: 118,
      tone: 'blue',
      stripe: true,
      badge: '建议 ≥24GB',
      title: '网银 U 盾 / 财务 / DX12',
      lines: ['首选 Parallels Desktop', '• 完整 Win11 ARM 虚拟机', '• 驱动与外设兼容性最稳', '• 省去折腾容器的时间成本'],
    }),
    svgBox({
      x: 538,
      y: 78,
      w: 238,
      h: 118,
      tone: 'ochre',
      stripe: true,
      badge: '零预算应急',
      title: '偶发测试与极客折腾',
      lines: ['选 VMware Fusion / UTM', '• 个人免费无订阅负担', '• 适合偶尔跑单个旧软件', '• 3D 加速弱于前两者'],
    }),
    svgBox({
      x: 24,
      y: 214,
      w: 752,
      h: 56,
      tone: 'warm',
      stripe: true,
      title: '下单前 2 步防踩坑流程',
      lines: ['1. 先查 CodeWeavers 兼容性数据库星级（4–5 星再装） → 2. 走 14 天免费试用跑通目标软件，再按需求决定买断还是订阅。'],
    }),
  ].join(''),
});

export const a08CrossoverArm64: EditorialBlogInput = {
  id: 'a0800000-2026-4108-8000-000000000008',
  slug: '2026/crossover-apple-silicon-without-rosetta',
  publishedAt: '2026-12-23T10:03:00+08:00',
  publishedUpdatedAt: '2026-12-28T22:50:00+08:00',
  title: 'CrossOver 摆脱 Rosetta 2 原生跑在 Apple Silicon 上：Mac 运行 Windows 软件与买断选型指南',
  summary: '苹果将在 macOS 28 大范围移除 Rosetta 2，CodeWeavers 已推出基于 Wine ARM64EC + FEX 的原生 Apple Silicon 版 CrossOver 预览。本文拆解新架构边界、32 位容器迁移避坑，以及 CrossOver、Parallels 与免费虚拟机的实测选型与购买路径。',
  tags: ['Mac', 'Apple Silicon', 'CrossOver', '清单'],
  doc: doc(
    p(
      '苹果已经明确时间表：',
      bold('macOS 27（Golden Gate）是最后一个完整支持 Rosetta 2 的系统版本'),
      '，到 2027 年发布的 macOS 28 将大范围移除通用 Rosetta 2 转译层（仅保留极少数未维护老游戏的受限兼容子集）。对于靠 MacBook / Mac mini 跑 Steam 游戏或 Windows 行业软件的用户来说，“Rosetta 2 退场后还能不能跑 x86 Windows 程序”成了最现实的卡点。',
    ),
    p(
      '从 2026 年 7 月放出的首个原生 ARM64 Preview 到年末迭代，CodeWeavers 已经交出了接棒方案：',
      bold('彻底绕开 Rosetta 2，在 Apple Silicon 上原生运行 CrossOver'),
      '，并计划于 ',
      bold('2027 年初随 CrossOver 27 正式版'),
      '全面落地。',
    ),
    h2('2026.12 实测近况与版本边界速查'),
    p('在决定是否升级或付费前，先看清当前各分支的真实可用状态（2026.12.28 核验）：'),
    table({
      caption: 'CrossOver 各版本分支与关键兼容边界（2026.12.28 核验）',
      headers: ['渠道 / 版本分支', '当前实测状态', '适用人群与已知限制'],
      rows: [
        [
          '**CrossOver 26 稳定版**',
          '**主力可用（仍依赖 Rosetta 2）**',
          '支持 macOS 10.15 至 macOS 27；含 Wine 11 改进与 D3DMetal 图形加速，现阶段玩 CS2、绝地潜兵 2 等主流 Steam 游戏最稳。',
        ],
        [
          '**CrossOver 27 ARM64 预览版**',
          '**测试可用（零 Rosetta 依赖）**',
          '需 **macOS 26.5+** 且仅支持 M 系列芯片（放弃 Intel Mac）；早期预览版暂缺完整 D3DMetal/DX12 支持，部分第三方启动器异常，**旧容器无法原地转 ARM64**。',
        ],
        [
          '**纯 32 位旧容器（32-bit Bottle）**',
          '**已停止维护（升级必看）**',
          '老 32 位 Windows 软件统一迁入 **64 位 WoW64 容器**运行；大版本切换前务必手动导出备份旧容器存档与注册表。',
        ],
        [
          '**内核级反作弊网游**',
          '**全方案均不稳**',
          'Valorant 等强依赖 Windows 内核驱动反作弊的联机游戏，在 CrossOver 与各类虚拟机下均无法保证正常运行，切勿为此付费。',
        ],
      ],
    }),
    h2('技术路线拆解：Wine ARM64EC + FEX 如何接棒 Rosetta 2？'),
    diagram(crossoverStackSvg, '图 1：CrossOver 从 Rosetta 2 整包转译切换为原生 ARM64 Wine + FEX + DXMT/D3DMetal'),
    quote('核心升级不是“再套一层模拟器”，而是把转译边界收缩到最内层——让 Wine 宿主、系统框架与 Metal 图形翻译（DXMT / D3DMetal）全部原生跑在 ARM64 上，只把 Windows x86/x64 业务指令交给定制版 FEX 在用户态即时翻译。'),
    ol([
      [bold('宿主与图形层全部原生 ARM64 化：'), 'Wine 宿主进程、macOS 系统调用封装，以及负责把 DirectX 翻译成 Metal 的 ', bold('DXMT + D3DMetal'), ' 图形管线，全部作为原生 ARM64 代码直接运行在 M 系列芯片上，告别 Rosetta 2 二次损耗。'],
      [bold('仅对 Windows 指令做局部用户态翻译（FEX）：'), '只有 Windows 程序本身的 ', code('x86 / x64'), ' 指令块，通过 Wine 10 引入的 ', bold('ARM64EC'), ' 接口交给适配 macOS 16KB 页大小的定制版 ', bold('FEX'), ' 即时翻译。'],
      [bold('演进时间线：'), code('Wine 8（PE / WoW64）'), ' → ', code('Wine 9（ARM 铺垫）'), ' → ', code('Wine 10（ARM64EC）'), ' → ', code('2026.07（macOS ARM64 Preview）'), ' → ', code('2027 初（CrossOver 27 正式版）'), '。'],
    ]),
    p('这种架构带来显著更低的内存开销和更短的图形渲染路径；代价则是旧的 x86 容器无法一键无缝转成原生 ARM64 容器，升级 CrossOver 27 时需新建 ARM64 容器重装应用。'),
    h2('升级前 1 分钟终端自检与容器备份命令'),
    p('切换预览版或大版本升级前，先检查本机系统版本与容器大小（注意：装了大型 Steam 游戏时容器动辄几十 GB，先看 ', code('du -sh'), ' 确认桌面磁盘余量充足再打包）：'),
    codeBlock(
      `# 1. 检查当前 macOS 版本（原生 ARM64 预览版需 macOS 26.5 及以上）与芯片架构
sw_vers && uname -m

# 2. 查看现有 CrossOver 容器占用空间与目录列表（确认磁盘余量够再备份）
du -sh ~/Library/Application\\ Support/CrossOver/Bottles/*

# 3. 一键将全部旧容器压缩备份到桌面（防止 32-bit 迁 WoW64 或新建 ARM64 容器时丢失存档）
tar -czvf ~/Desktop/crossover_bottles_backup_$(date +%Y%m%d).tar.gz \\
  -C ~/Library/Application\\ Support/CrossOver Bottles`,
      'bash',
    ),
    h2('Mac 跑 Windows 软件：四种主流方案怎么选？'),
    diagram(macWindowsDecisionSvg, '图 2：30 秒按主力场景与内存余量分流决策'),
    table({
      caption: 'CrossOver、Parallels Desktop、VMware Fusion / UTM 与社区 Wine 核心参数对比',
      headers: ['对比维度', 'CrossOver（Wine + FEX）', 'Parallels Desktop（Win11 ARM）', 'VMware Fusion / UTM', 'Whisky / 社区原生 Wine'],
      rows: [
        ['**底层原理**', 'API 指令层按需转译，无需装 Windows', '完整虚拟运行 Windows 11 ARM 系统', '免费桌面虚拟化系统', '社区基于旧版 Wine + GPTK 封装'],
        ['**内存门槛**', '**8GB–16GB 即可流畅运行**', '常驻吃内存，**建议 24GB 起步**', '建议 16GB–24GB 起步', '16GB 即可，无后台常驻负担'],
        ['**最擅长场景**', '**Steam 单机大作、独立工具、轻量 Win 软件**', '**网银 U 盾、重度 Office 宏、工业/财务软件、DX12 兜底**', '偶尔测软件兼容性、零预算应急', '极客折腾老游戏、单一绿色小工具'],
        ['**核心短板**', '复杂驱动/U 盾不支持，ARM64 预览版打磨中', '按年订阅贵，挂后台明显影响续航', '3D 图形加速弱于前两者', '上游跟进滞后，macOS 28 后需自修'],
        ['**费用模式**', '14 天免费试用 / 永久授权含 1 年更新或终身升级版', '14 天免费试用 / 订阅或单版本买断', '个人免费', '开源免费'],
      ],
    }),
    h3('实测选型与购买避坑建议（国内版 vs 国际版差异）'),
    p('走完 ', bold('14 天免费试用'), '确认目标软件能跑通后，决定入手正版授权时务必分清国内外渠道的授权规则与售后差异：'),
    ol([
      [
        bold('图便宜用支付宝买当前版本（含 1 年升级）'),
        '：中国大陆授权代理中文站（如 ',
        code('crossoverchina.com'),
        '）活动价常在 ￥199 左右，支持支付宝/微信，属于',
        bold('当前版本永久授权 + 含 1 年新版本免费更新'),
        '。适合预算敏感、先稳定用当前与下一大版本的国内用户——但注意国内代理通常',
        bold('售出不退不换'),
        '，务必试用满意后再付。',
      ],
      [
        bold('想一次买断终身跨大版本更新（CrossOver Life）或用外币卡叠折扣码'),
        '：国内代理站',
        bold('不出售终身永久更新版'),
        '。如果你确定未来多年都在 Mac 上持续追 CrossOver 27 / 28 / 29 的原生 ARM64 更新，或希望直接走原厂售后、叠加社区 20%–25% 折扣码/黑五促销，可直接看国际官网：',
        sponsoredLink('CodeWeavers 国际官网直达（14 天免费试用 / CrossOver+ 与独占 CrossOver Life 终身版）↗', AFFILIATE_LINKS.CODEWEAVERS_AFFILIATE_URL),
      ],
      [
        bold('要跑网银 U 盾、财务报税软件或 CrossOver 暂不兼容的 DX12 应用'),
        '：别硬磕 Wine 转译层，直接上虚拟机更省时间（16GB 以下内存慎入）：国内支持支付宝的 ',
        sponsoredLink('Parallels Desktop 正版授权特惠（数码荔枝）↗', AFFILIATE_LINKS.LIZHI_PARALLELS_AFFILIATE_URL),
        '，也可先看 ',
        sponsoredLink('Parallels 官网 14 天免费试用 ↗', AFFILIATE_LINKS.PARALLELS_IMPACT_URL),
        '。',
      ],
      [
        bold('顺手配齐 Mac 散热监控与效率工具栈'),
        '：长时间跑转译游戏时 M 芯片发热明显，如果你同时需要状态栏监控（iStat Menus）、清理或视频下载工具，单买不如核算合集是否回本：',
        sponsoredLink('Setapp 正版 Mac 工具合集（单账号畅用 300+ 款正版应用）↗', AFFILIATE_LINKS.SETAPP_IMPACT_URL),
      ],
    ]),
    p(italic('透明披露：上方部分商业软件链接可能包含合作伙伴追踪参数；你通过链接试用或购买的价格与官网完全一致，相关少量佣金用于支持向上研究所持续维护实测指南。')),
    h2('官方技术博客与兼容性查询'),
    ul([
      [bold('先查再装，避免盲测：'), '安装大型游戏前先在官方 Compatibility Center 搜英文名看社区星级（4–5 星基本开箱即用，1–2 星直接改用虚拟机）。'],
    ]),
    bookmark({
      url: 'https://www.codeweavers.com/blog/mjohnson/2026/7/31/crossover-preview-the-right-to-bear-arm64-on-mac',
      title: 'CodeWeavers 官方博客：CrossOver Preview ARM64 on Mac',
      description: '详解 4 年 Wine ARM64EC 演进史、macOS 版 FEX 移植、DXMT 原生编译与 macOS 26.5+ 路线图。',
      tags: 'CrossOver, ARM64, FEX',
    }),
    bookmark({
      url: AFFILIATE_LINKS.CODEWEAVERS_AFFILIATE_URL,
      title: 'CrossOver 国际官网与兼容性数据库',
      description: '购买前可先查询目标游戏/软件星级兼容报告，并下载 14 天全功能免费试用版。',
      tip: '务必先试用确认目标软件无报错，再决定走国内 ¥199 还是国际官网 CrossOver Life。',
      tags: 'Mac, Windows 兼容层',
      sponsored: true,
    }),
  ),
};
