import { bold, bookmark, code, codeBlock, diagram, doc, h2, p, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const virtuosoArchSvg = svgCanvas({
  prefix: 'a04-arch',
  height: 342,
  title: 'Virtuoso Bridge Lite 跨机架构：AI Agent 如何远程驱动 Cadence Virtuoso',
  subtitle: '本地只装轻量 Python 客户端，通过持久化 SSH 隧道（含跳板机）接管远端 Linux EDA 服务器上的 CIW 与 Spectre',
  footer: '核对版本：Arcadia-1/virtuoso-bridge-lite v1.1.3（1,309★ · MIT · 清华 / ETH Zurich 团队）',
  body: [
    svgPanel({ x: 24, y: 74, w: 214, h: 224, title: '本地端（Mac/Win/Linux）', tag: '4 入口', tone: 'warm' }),
    svgBox({ x: 38, y: 108, w: 186, h: 36, tone: 'accent', align: 'center', title: 'SKILL（AGENTS.md）', monoTitle: false }),
    svgBox({ x: 38, y: 152, w: 186, h: 36, tone: 'blue', align: 'center', title: 'MCP Server', monoTitle: true }),
    svgBox({ x: 38, y: 196, w: 186, h: 36, tone: 'teal', align: 'center', title: 'CLI：virtuoso-bridge', monoTitle: true }),
    svgBox({ x: 38, y: 240, w: 186, h: 42, tone: 'neutral', align: 'center', title: 'Python SDK', lines: ['无远端 Python 依赖'] }),

    svgArrow({ prefix: 'a04-arch', x1: 238, y1: 186, x2: 332, y2: 186, tone: 'accent', width: 2, label: '持久 SSH 隧道', labelDy: -10 }),
    svgBox({ x: 246, y: 204, w: 80, h: 46, tone: 'ochre', align: 'center', titleSize: 11, bodySize: 10, title: '多 Profile', lines: ['支持跳板机', '断线自恢复'] }),

    svgPanel({ x: 334, y: 74, w: 442, h: 224, title: '远端 EDA 服务器（Linux）', tag: 'Cadence 侧', tone: 'teal' }),
    svgBox({
      x: 350,
      y: 108,
      w: 170,
      h: 92,
      tone: 'neutral',
      stripe: true,
      bodySize: 10.5,
      title: 'Virtuoso CIW 监听',
      lines: ['• 粘贴 load(...) 启动', '• 原生执行 SKILL 代码', '• 自动端口发现模式'],
    }),
    svgArrow({ prefix: 'a04-arch', x1: 520, y1: 154, x2: 554, y2: 154, tone: 'teal' }),
    svgBox({
      x: 556,
      y: 106,
      w: 204,
      h: 96,
      tone: 'blue',
      title: '三大交互式 EDA 域',
      lines: ['1. Schematic：建原理图/连线', '2. Layout：版图与层次操作', '3. Maestro：ADE 仿真与角点'],
    }),

    svgBox({
      x: 350,
      y: 214,
      w: 410,
      h: 68,
      tone: 'warm',
      stripe: true,
      bodySize: 10.5,
      title: '独立 Spectre 仿真 + PSF 波形解析（无需打开 GUI）',
      lines: ['• 直接拉起远端 spectre 跑网表，解析 PSF 结果回传 Agent'],
    }),
  ].join(''),
});

const bridgeCompareSvg = svgCanvas({
  prefix: 'a04-cmp',
  height: 326,
  title: '选型对照：Virtuoso Bridge Lite vs 老牌 skillbridge',
  subtitle: '两者解决的痛点不同：前者面向远程服务器与 AI Agent 闭环，后者面向本机 Python 强类型 IDE 开发',
  footer: '建议：连跳板机跑 AI 辅助仿真选 Virtuoso Bridge Lite；在 EDA 本机写重度 SKILL 封装脚本选 skillbridge',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 30,
      rowH: 36,
      cols: [
        { label: '对比维度', width: 150 },
        { label: 'Virtuoso Bridge Lite', width: 300 },
        { label: 'skillbridge（传统方案）', width: 302 },
      ],
      rows: [
        [
          { text: '远端 SSH / 跳板机', bold: true },
          { text: '原生内置持久隧道 + 多 Profile', tone: 'teal' },
          { text: '仅面向本机（远端需自行打洞）', tone: 'warm' },
        ],
        [
          { text: 'AI Agent 接入', bold: true },
          { text: '原生 SKILL / MCP / CLI 三件套', tone: 'teal' },
          { text: '无内置，需自行包装工具层', tone: 'neutral' },
        ],
        [
          { text: 'Spectre 与 PSF', bold: true },
          { text: '支持独立跑仿真并解析 PSF 结果', tone: 'blue' },
          { text: '只聚焦 Virtuoso 进程内 SKILL', tone: 'neutral' },
        ],
        [
          { text: 'Python ↔ SKILL 映射', bold: true },
          { text: '轻量字符串/文件加载（.il 友好）', tone: 'warm' },
          { text: '强类型双向对象映射 + IDE 补全', tone: 'teal' },
        ],
        [
          { text: '多会话自动发现', bold: true },
          { text: '支持 VB_AUTO_SESSIONS=1 自动端口', tone: 'blue' },
          { text: '需手动指定本地 Workspace ID', tone: 'neutral' },
        ],
      ],
    }),
  ].join(''),
});

export const a04VirtuosoBridge: EditorialBlogInput = {
  id: 'a0400000-2026-4104-8000-000000000004',
  slug: '2026/virtuoso-bridge-lite-ic-design-automation',
  publishedAt: '2026-12-23T10:07:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:07:00+08:00',
  title: 'Virtuoso Bridge Lite 详解：让 AI Agent 远程驱动 Cadence Virtuoso 芯片设计',
  summary: '两张图讲清 Virtuoso Bridge Lite 如何用持久 SSH 隧道打通本地 AI Agent 与远端 Cadence Virtuoso / Spectre，附 4 步接入命令与 skillbridge 选型对照。',
  tags: ['AI', '项目'],
  doc: doc(
    p(
      '模拟 IC 工程师日常面临一个非常现实的断层：',
      bold('AI 编程工具跑在本地笔记本上，但 Cadence Virtuoso 和 PDK 锁在公司内网 Linux 服务器里'),
      '。',
      bold('Virtuoso Bridge Lite'),
      '（MIT 开源，1.3k+ Stars，清华与 ETH Zurich 团队维护）用极轻的 SSH 桥接层把这条链路接通，让 Claude Code、Codex 或 Python 脚本直接操纵原理图、版图、Maestro 与 Spectre 仿真。',
    ),
    h2('架构一图看懂：4 种入口直连远端 EDA'),
    diagram(virtuosoArchSvg, '图 1：Virtuoso Bridge Lite 本地入口、SSH 隧道与远端 Cadence 四大能力域'),
    h2('4 步打通本地到远端 Virtuoso'),
    codeBlock(
      `# 1. 本地安装（推荐 uv）
uv venv .venv && uv pip install -e .

# 2. 初始化远端 EDA 服务器 Profile（支持 ~/.ssh/config 跳板机）
virtuoso-bridge init user@eda-server

# 3. 启动本地桥接并打印 CIW 加载语句
virtuoso-bridge start
# 将终端输出的 load("...") 粘贴进远端空闲的 Virtuoso CIW 窗口

# 4. 检查连通状态
virtuoso-bridge status`,
      'bash',
    ),
    ul([
      [bold('多会话不冲突：'), '在需要同时开多个 Virtuoso 窗口时，可在环境变量开启 ', code('VB_AUTO_SESSIONS=1'), '，自动分配端口并登记会话。'],
      [bold('安全边界：'), '桥接命令拥有你当前 EDA 账号的完整操作权限——建议先在独立测试库跑 Agent 自动化，避免直接修改流片主库。'],
    ]),
    h2('和老牌 skillbridge 怎么选？'),
    diagram(bridgeCompareSvg, '图 2：Virtuoso Bridge Lite 与 skillbridge 的核心能力对比'),
    h2('官方仓库与中文文档'),
    bookmark({
      url: 'https://github.com/Arcadia-1/virtuoso-bridge-lite',
      title: 'Arcadia-1/virtuoso-bridge-lite',
      description: '支持通过 CLI、Python、SKILL 与 MCP 远程驱动 Cadence Virtuoso 和 Spectre 的开源桥接工具。',
      tip: '仓库内置 AGENTS.md 风格 Skill，可直接给 Claude Code / Codex 加载。',
      tags: 'EDA, Virtuoso, MCP',
    }),
    bookmark({
      url: 'https://virtuoso-bridge.tokenzhang.com/guide/?lang=zh',
      title: 'Virtuoso Bridge 官方中文指南',
      description: '包含多 Profile SSH 跳板机配置、Schematic/Layout/Maestro 示例与 PSF 仿真解析说明。',
      tags: '中文文档, 模拟 IC',
    }),
  ),
};
