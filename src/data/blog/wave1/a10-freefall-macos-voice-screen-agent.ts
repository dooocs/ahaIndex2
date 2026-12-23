import { bold, bookmark, code, codeBlock, diagram, doc, h2, ol, p, quote } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgPathArrow, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const freefallLoopSvg = svgCanvas({
  prefix: 'a10-loop',
  height: 356,
  title: 'Freefall 流式双模型架构：为什么能做到「边说话边点击」？',
  subtitle: '快慢分层 + 零模型即时指令 + 行级流式执行，配合安全闸门与人工一键夺权',
  footer: '核对版本：walidboulanouar/freefall v0.3.0（40.8k★ · MIT · macOS 14+ Apple Silicon；Win/Linux 预览中）',
  body: [
    svgBox({ x: 24, y: 80, w: 158, h: 66, tone: 'warm', align: 'center', title: 'ScreenCaptureKit', lines: ['画面变化才截帧', '低延迟带时间戳'] }),
    svgBox({ x: 24, y: 162, w: 158, h: 66, tone: 'warm', align: 'center', title: '实时语音输入', lines: ['⌃Space 按住说话', '可选本地 Whisper'] }),

    svgArrow({ prefix: 'a10-loop', x1: 182, y1: 113, x2: 222, y2: 113, tone: 'ink' }),
    svgArrow({ prefix: 'a10-loop', x1: 182, y1: 195, x2: 222, y2: 195, tone: 'ink' }),

    svgPanel({ x: 224, y: 74, w: 280, h: 162, title: '双层大脑（支持任意 vendor:model）', tag: '流式输出', tone: 'blue' }),
    svgBox({ x: 238, y: 106, w: 252, h: 54, tone: 'teal', stripe: true, bodySize: 10.5, title: '快层：Decision + 1ms 即时指令', lines: ['「滚动 / 切标签 / 开应用」免调模型'] }),
    svgBox({ x: 238, y: 170, w: 252, h: 54, tone: 'neutral', stripe: true, bodySize: 10.5, title: '慢层：Planner 规划模型', lines: ['流式吐出单行 click/type 立刻执行'] }),

    svgArrow({ prefix: 'a10-loop', x1: 504, y1: 155, x2: 540, y2: 155, tone: 'accent', label: '逐行过检', labelDy: -8 }),

    svgPanel({ x: 542, y: 74, w: 234, h: 162, title: '安全闸门 → macOS 执行器', tag: '随时接管', tone: 'accent' }),
    svgBox({ x: 556, y: 106, w: 206, h: 54, tone: 'ochre', title: 'Safety Gate 风险拦截', lines: ['规则校验 · 危险操作二次确认'] }),
    svgBox({ x: 556, y: 170, w: 206, h: 54, tone: 'neutral', title: 'Executor（键鼠/无障碍）', lines: ['执行动作后新画面回流闭环'] }),

    svgPathArrow({
      prefix: 'a10-loop',
      d: 'M 659 236 L 659 270 L 103 270 L 103 230',
      tone: 'teal',
      dashed: true,
      label: '画面闭环回传 ScreenCaptureKit',
      lx: 382,
      ly: 265,
    }),

    svgBox({
      x: 24,
      y: 284,
      w: 752,
      h: 40,
      tone: 'ink',
      align: 'center',
      titleSize: 12,
      title: '最高优先级人工接管：连按两次 Esc 立即急停 · 只要你碰一下鼠标或键盘，Agent 立刻暂停让权',
    }),
  ].join(''),
});

const freefallModesSvg = svgCanvas({
  prefix: 'a10-modes',
  height: 344,
  title: '四种安全执行模式与主流竞品对比（2026 年 12 月）',
  subtitle: '先从 Dry-run / Guide 摸清模型脾气，确认可控再切到 Background 或 Drive 模式',
  footer: '隐私选项：开启 --stt whisper-local 可把语音识别锁死在 127.0.0.1 本机；--exclude-app 可把密码管理器移出截屏',
  body: [
    svgBox({ x: 24, y: 76, w: 178, h: 72, tone: 'neutral', badge: '最安全', title: 'Dry-run 演练', lines: ['只展示计划步骤', '绝不触发任何点击'] }),
    svgBox({ x: 215, y: 76, w: 178, h: 72, tone: 'blue', badge: '只指路', title: 'Guide 引导', lines: ['屏幕画圈/箭头', '手把手教你点'] }),
    svgBox({ x: 406, y: 76, w: 178, h: 72, tone: 'teal', badge: '不抢鼠标', title: 'Background 后台', lines: ['在指定应用内执行', '你的光标照常办公'] }),
    svgBox({ x: 597, y: 76, w: 179, h: 72, tone: 'accent', badge: '全接管', title: 'Drive 驾驶', lines: ['直接操作键鼠', '高危动作弹窗确认'] }),

    svgTable({
      x: 24,
      y: 164,
      headerH: 28,
      rowH: 36,
      cols: [
        { label: '产品', width: 162 },
        { label: '开源协议', width: 136, align: 'center' },
        { label: '模型自由度', width: 234 },
        { label: '价格门槛', width: 220 },
      ],
      rows: [
        [
          { text: 'Freefall', bold: true },
          { text: 'MIT 完全开源', tone: 'teal' },
          { text: '任意模型 + Ollama 本地 + Codex 订阅' },
          { text: '免费（仅付你自己的 API 用量）', tone: 'teal' },
        ],
        [
          { text: 'OpenAI Skydive', bold: true },
          { text: '闭源', tone: 'warm' },
          { text: '仅限 OpenAI 官方模型' },
          { text: 'ChatGPT Pro 起（$100+/月）', tone: 'accent' },
        ],
        [
          { text: 'HeyClicky', bold: true },
          { text: '闭源商业化', tone: 'warm' },
          { text: '由厂商指定后端模型' },
          { text: '免费档 + $20 / $100 订阅', tone: 'ochre' },
        ],
      ],
    }),
  ].join(''),
});

export const a10Freefall: EditorialBlogInput = {
  id: 'a1000000-2026-4110-8000-000000000010',
  slug: '2026/freefall-macos-voice-screen-agent',
  publishedAt: '2026-12-23T10:01:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:01:00+08:00',
  title: 'Freefall 上手指南：macOS 开源语音屏幕 AI 代理，自由接入任意大模型',
  summary: '两张图拆解 40.8k Star 的 OpenAI Skydive 开源替代品 Freefall：流式双模型如何把操作延迟压到毫秒级，4 种安全模式怎么选，以及一键安装与 3 项 macOS 权限配置。',
  tags: ['AI', '项目'],
  doc: doc(
    p(
      bold('Freefall'),
      '（MIT 开源，40.8k+ Stars，',
      code('v0.3.0'),
      '）被称为 OpenAI Skydive 的开源替代品，核心体验只有四个字：',
      bold('「说话，它来点」'),
      '。它不是把整张桌面反复丢给慢吞吞的多模态模型瞎猜，而是用',
      bold('变帧截图 + 1ms 本地快指令 + 流式逐行执行 + 安全闸门'),
      '，让你在 macOS 上用任意大模型（含本地 Ollama 或已登录的 ChatGPT Codex 计划）自然语音操作电脑。',
    ),
    h2('原理一图看懂：为什么响应像本地软件一样跟手？'),
    diagram(freefallLoopSvg, '图 1：Freefall 画面变帧采集、双层决策与流式安全执行闭环'),
    h2('四种安全模式与竞品对比'),
    diagram(freefallModesSvg, '图 2：Freefall 4 种权限梯度模式及与 OpenAI Skydive / HeyClicky 的核心差异'),
    h2('1 分钟安装与 macOS 权限核对'),
    codeBlock(
      `# 官方一键安装脚本（内置 SHA256SUMS 校验并自动清理隔离标记）
curl -fsSL https://walidboulanouar.github.io/freefall/install.sh | sh`,
      'bash',
    ),
    ol([
      [bold('机型前提：'), '原生面向 ', bold('macOS 14+ Apple Silicon（M 系列芯片）'), '，不支持 Intel Mac；Windows MSI 与 Linux AppImage 目前处于预览阶段。'],
      [bold('必须授予 3 项系统权限给 Freefall.app 本身：'), '在系统设置 → 隐私与安全性中打开', bold('屏幕录制、辅助功能、麦克风'), '（注意是给 ', code('Freefall.app'), ' 授权，而非给终端）。'],
      [bold('接入模型或本地隐私语音：'), '用 ', code('vendor:model'), ' 指定任意 OpenAI / Anthropic / Gemini / OpenRouter / Ollama 模型；重视语音隐私可开启 ', code('--stt whisper-local'), '（仅监听 ', code('127.0.0.1'), '），并用 ', code('--exclude-app <bundle-id>'), ' 屏蔽密码管理器与私密聊天窗口。'],
    ]),
    quote('安全底线：任何能帮你点鼠标的工具都要守住隐私边界——首次使用建议开 Dry-run 或 Guide 模式试跑，且不要对银行、密钥管理类窗口放权。'),
    h2('官方仓库与主页'),
    bookmark({
      url: 'https://github.com/walidboulanouar/freefall',
      title: 'walidboulanouar/freefall',
      description: '40.8k+ Star MIT 开源语音+屏幕操作 Agent，支持 MCP 协议、任意大模型与本地 Whisper 语音识别。',
      tip: '支持直接接入你已登录的 ChatGPT Codex CLI 计划，无需单独申请 API Key。',
      tags: 'Freefall, macOS, Computer Use',
    }),
    bookmark({
      url: 'https://freefall.run/',
      title: 'Freefall 官网（freefall.run）',
      description: '查看各模型安全评测榜、Live 全双工模式演示与最新发行版说明。',
      tags: '官网, 演示',
    }),
  ),
};
