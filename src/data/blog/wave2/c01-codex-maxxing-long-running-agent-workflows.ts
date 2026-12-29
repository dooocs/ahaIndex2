import { bold, bookmark, code, codeBlock, diagram, doc, h2, link, p, quote, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgPathArrow, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const codexLoopSvg = svgCanvas({
  prefix: 'c01-loop',
  height: 332,
  title: '一图总览：Codex 长任务六层闭环',
  subtitle: '提炼自 OpenAI 27 页官方白皮书与 Jason Liu（Instructor 作者）一线实践',
  footer: '核心转变：从「一句提示词换一段回答」变成「带记忆、有定时心跳、靠测试交卷的工作流」',
  body: [
    svgPanel({ x: 24, y: 74, w: 232, h: 156, title: '1. 记忆层', tag: '防失忆', tone: 'blue' }),
    svgBox({
      x: 38,
      y: 106,
      w: 204,
      h: 50,
      tone: 'neutral',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '置顶常驻会话 + 压缩',
      lines: ['每条工作流固定独立线程'],
    }),
    svgBox({
      x: 38,
      y: 166,
      w: 204,
      h: 50,
      tone: 'warm',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: 'Git 托管 Markdown 库',
      lines: ['用 git diff 审查新增记忆'],
    }),

    svgArrow({ prefix: 'c01-loop', x1: 256, y1: 152, x2: 284, y2: 152, tone: 'blue' }),

    svgPanel({ x: 286, y: 74, w: 228, h: 156, title: '2. 调度层', tag: '自推进', tone: 'teal' }),
    svgBox({
      x: 300,
      y: 106,
      w: 200,
      h: 50,
      tone: 'teal',
      titleSize: 12,
      bodySize: 10.5,
      title: 'Heartbeat 线程心跳',
      lines: ['定时唤醒原会话巡检起草'],
    }),
    svgBox({
      x: 300,
      y: 166,
      w: 200,
      h: 50,
      tone: 'neutral',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: 'Skills + 中途插话',
      lines: ['固化方法 · 跑偏随时打断'],
    }),

    svgArrow({ prefix: 'c01-loop', x1: 514, y1: 152, x2: 542, y2: 152, tone: 'teal' }),

    svgPanel({ x: 544, y: 74, w: 232, h: 156, title: '3. 触手与验收层', tag: '可验证', tone: 'accent' }),
    svgBox({
      x: 558,
      y: 106,
      w: 204,
      h: 50,
      tone: 'ochre',
      titleSize: 12,
      bodySize: 10.5,
      title: '三类执行面按需隔离',
      lines: ['$browser/@chrome/@computer'],
    }),
    svgBox({
      x: 558,
      y: 166,
      w: 204,
      h: 50,
      tone: 'accent',
      titleSize: 12,
      bodySize: 10.5,
      title: 'GOAL.md 测试集交卷',
      lines: ['侧栏直接批注 HTML 产物'],
    }),

    svgPathArrow({
      prefix: 'c01-loop',
      d: 'M 660 230 L 660 262 L 140 262 L 140 230',
      tone: 'ink',
      dashed: true,
      label: '人工拍板关键动作 → 决策写回 Markdown 记忆仓',
      lx: 400,
      ly: 258,
    }),
  ].join(''),
});

const codexFilesSvg = svgCanvas({
  prefix: 'c01-files',
  height: 288,
  title: '跨天项目不跑偏：三份文件职责彻底分开',
  subtitle: '不要只丢一句「按计划文档实现」——把终点标准、当前路线与实测流水拆成三份独立契约',
  footer: '白皮书金句：没有验证器的野心只是许愿（Ambition without verification is just a wish）',
  body: [
    svgBox({
      x: 24,
      y: 78,
      w: 236,
      h: 118,
      badge: '契约 01',
      title: 'GOAL.md（定死终点）',
      tone: 'accent',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['什么结果必须为真才算完？', '写明回归测试与异常断言', '中途改方案也不准放水标准'],
    }),
    svgArrow({ prefix: 'c01-files', x1: 260, y1: 137, x2: 282, y2: 137, tone: 'accent' }),
    svgBox({
      x: 284,
      y: 78,
      w: 232,
      h: 118,
      badge: '契约 02',
      title: 'PLAN.md（动态路线）',
      tone: 'blue',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['当前准备怎么走到终点？', '记录模块拆分与阶段检查点', '遇阻可随时调整技术路径'],
    }),
    svgArrow({ prefix: 'c01-files', x1: 516, y1: 137, x2: 538, y2: 137, tone: 'blue' }),
    svgBox({
      x: 540,
      y: 78,
      w: 236,
      h: 118,
      badge: '契约 03',
      title: 'WORKLOG.md（证据账）',
      tone: 'teal',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['到现在真实发生了什么？', '追加时间戳、命令输出与报错', '防下一轮唤醒重复踩死胡同'],
    }),
    svgBox({
      x: 24,
      y: 210,
      w: 752,
      h: 38,
      tone: 'warm',
      align: 'center',
      titleSize: 11.5,
      title: '三类界面触手分工：本地预览用 $browser · 已登录多标签页用 @chrome · 纯桌面 GUI 软件才开 @computer',
    }),
  ].join(''),
});

const codexGatesSvg = svgCanvas({
  prefix: 'c01-gates',
  height: 316,
  title: '安全防失控：五级动作授权阶梯',
  subtitle: '外部邮件、网页与群消息一律当「不可信输入」；准备材料可全自动，产生外部后果必须过人',
  footer: '起步建议：前 7 天只开 L1–L2（定时巡检 + 生成带原链接草稿），跑稳后再按白名单放开 L3',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 34,
      cols: [
        { label: '授权等级', width: 150 },
        { label: '默认门禁', width: 168, align: 'center' },
        { label: '典型动作示例', width: 434 },
      ],
      rows: [
        [
          { text: 'L1 只读采集', bold: true },
          { text: '白名单源放行', tone: 'teal' },
          { text: '读指定 Slack 频道、邮箱标签、Linear 视图或本地代码' },
        ],
        [
          { text: 'L2 准备决策面', bold: true },
          { text: '自动 + 强制附源链', tone: 'teal' },
          { text: '汇总早晚简报、起草回复草稿、生成单文件 index.html' },
        ],
        [
          { text: 'L3 内部记账', bold: true },
          { text: 'git diff 事后复核', tone: 'blue' },
          { text: '更新记忆仓 open-loops.md、追加 WORKLOG.md' },
        ],
        [
          { text: 'L4 代表本人对外', bold: true },
          { text: '每次发送前确认', tone: 'ochre' },
          { text: '发邮件、群内回帖、合并 PR、改外部工单状态' },
        ],
        [
          { text: 'L5 高危不可逆', bold: true },
          { text: '永久由人亲手操作', tone: 'accent' },
          { text: '付款采购、改权限密钥、删除数据、生产环境发布' },
        ],
      ],
    }),
  ].join(''),
});

export const c01CodexMaxxing: EditorialBlogInput = {
  id: 'c0100000-2026-4201-8000-000000000001',
  slug: '2026/codex-maxxing-long-running-agent-workflows',
  publishedAt: '2026-12-29T10:00:00+08:00',
  publishedUpdatedAt: '2026-12-29T10:00:00+08:00',
  title: 'OpenAI Codex 长任务白皮书图解',
  summary: '三张图拆解 OpenAI 官方 27 页《Codex-maxxing for long-running work》白皮书与 Jason Liu 实战体系：置顶会话、Git 记忆库、Heartbeat 定时巡检、GOAL/PLAN/WORKLOG 三分离与五级授权边界。',
  tags: ['AI', 'Agent工程', 'Codex', '工作流'],
  doc: doc(
    p(
      '很多开发者搜的「',
      bold('Codex 白皮书'),
      '」，是 OpenAI 基于 Codex DevEx 工程师 ',
      bold('Jason Liu'),
      '（',
      code('Instructor'),
      ' 作者）实战经验发布的 27 页指南 ',
      bold('《Codex-maxxing for long-running work》'),
      '。它解决的核心痛点很直接：当任务从 10 分钟改函数变成跨几天的重构或项目跟进时，怎样让 AI 不失忆、不瞎改、不假装完工。',
    ),
    h2('1. 全局架构：六层长任务闭环'),
    diagram(codexLoopSvg, '图 1：Codex-maxxing 六层工作流——把聊天、记忆、定时心跳与验收彻底解耦'),
    quote('核心思路：代码放业务仓库，人物偏好、历史拍板与未闭环事项单独放进一个 Git 托管的 Markdown 记忆仓；每次唤醒同一置顶会话（Heartbeat），让工作在你离开电脑后继续推进。'),
    h2('2. 防跑偏契约：三文件分离法'),
    diagram(codexFilesSvg, '图 2：GOAL.md、PLAN.md 与 WORKLOG.md 三分离契约及三类执行面分工'),
    p(
      '如果你本机同时跑着 ',
      code('Claude Code'),
      ' 与 ',
      code('Codex CLI'),
      '，还可以配合 ',
      link('PopAgent 本地总控台', '/blog/2026/popagent-local-ui-for-claude-code-and-codex', true),
      ' 做跨引擎只读复核，或用 ',
      link('Billion-Context', '/blog/2026/billion-context-llm-compression', true),
      ' 守住超长会话的前缀缓存命中率。',
    ),
    h2('3. 安全边界：五级动作授权阶梯'),
    diagram(codexGatesSvg, '图 3：把「准备决策材料」与「产生外部后果」严格切开的五级门禁'),
    h2('4. 最小目录与 GOAL.md 模板'),
    codeBlock(
      `# 1. 独立于代码仓的 Git 记忆库目录
workspace-vault/
├── AGENTS.md           # 写入规则：何时更新人物、决策与闭环状态
├── open-loops.md       # 待跟进事项清单
├── decisions/          # YYYY-MM-DD-topic.md（拍板结论 + 原因）
└── runs/task-01/
    ├── GOAL.md         # 验收契约与测试 Oracle（定死不轻易改）
    ├── PLAN.md         # 当前实现路线（随探索动态更新）
    └── WORKLOG.md      # 实测命令输出、报错记录与下一步

# 2. 强验收 GOAL.md 最小写法
cat <<'EOF' > GOAL.md
## Outcome & Oracle
1. pytest tests/parser/ 全部通过（0 failed, 0 skipped）
2. 空载荷输入返回明确错误码，并将日志链接记入 WORKLOG.md
## Guardrails
- 禁止改动生产配置；安装新依赖或外发消息前必须暂停等人工确认
EOF`,
      'bash',
      { label: '记忆仓与 GOAL.md 启动模板' },
    ),
    ul([
      [bold('产物优先用单文件 HTML：'), '让 Agent 直接生成零依赖 ', code('index.html'), ' 或表格在侧栏预览批注，比纯文本计划书直观得多。'],
      [bold('四段式反馈替代“再改改”：'), '纠偏时按「具体现象 → 造成的阻碍 → 期望方向 → 验收标准」四句话给指令。日常高频跑多模型长任务时，也可先去 ', link('福利栏目（/deals）', '/deals', true), ' 核对可用的官方 API 额度。'],
    ]),
    h2('白皮书与一手原文'),
    bookmark({
      url: 'https://openai.com/index/codex-maxxing-long-running-work/',
      title: 'OpenAI 官方指南：Codex-maxxing for long-running work',
      description: 'OpenAI 官方发布的 Codex 长任务持久化工作空间指南与 27 页 PDF 白皮书下载入口。',
      tags: 'OpenAI, Codex, 官方白皮书',
    }),
    bookmark({
      url: 'https://jxnl.co/writing/2026/05/10/codex-maxxing/',
      title: 'Jason Liu 原文：Codex-maxxing',
      description: 'Jason Liu 撰写的实战笔记，详述 Compaction、Git 记忆仓、Appshots、Heartbeats 与可验证 Goals。',
      tags: 'Jason Liu, Agent工作流',
    }),
  ),
};
