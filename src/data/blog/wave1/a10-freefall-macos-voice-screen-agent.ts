import { AFFILIATE_LINKS } from '../../../config/affiliates.ts';
import { bold, bookmark, code, codeBlock, diagram, doc, h2, h3, italic, ol, p, quote, sponsoredLink, table, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgPathArrow } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const freefallLoopSvg = svgCanvas({
  prefix: 'a10-loop',
  height: 356,
  title: 'Freefall 流式双模型架构：为什么能做到「边说话边点击」？',
  subtitle: '快慢分层 + 零模型即时指令 + 行级流式执行，配合安全闸门与人工一键夺权',
  footer: '核对版本：walidboulanouar/freefall v0.3.x（40.8k+★ · MIT · macOS 14+ Apple Silicon / Win MSI）',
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
  height: 292,
  title: '四种安全执行梯度与 macOS 隐私防线',
  subtitle: '建议按「Dry-run → Guide → Background → Drive」逐步放权，避免首次上手直接全接管',
  footer: '隐私防线：--stt whisper-local 锁死本机 127.0.0.1 识别 · --exclude-app 将密码管理器与聊天窗口移出截屏',
  body: [
    svgBox({ x: 24, y: 78, w: 178, h: 80, tone: 'neutral', badge: '最安全', title: '1. Dry-run 演练', lines: ['只展示计划步骤', '绝不触碰键鼠'] }),
    svgBox({ x: 215, y: 78, w: 178, h: 80, tone: 'blue', badge: '只指路', title: '2. Guide 引导', lines: ['屏幕画圈与箭头', '由你本人点击'] }),
    svgBox({ x: 406, y: 78, w: 178, h: 80, tone: 'teal', badge: '不抢鼠标', title: '3. Background', lines: ['锁定单一目标窗', '前台照常打字'] }),
    svgBox({ x: 597, y: 78, w: 179, h: 80, tone: 'accent', badge: '全接管', title: '4. Drive 驾驶', lines: ['连续操作键鼠', '高危动作需确认'] }),

    svgBox({
      x: 24,
      y: 178,
      w: 240,
      h: 72,
      tone: 'warm',
      stripe: true,
      title: '必授权限 1：屏幕录制',
      lines: ['授予 Freefall.app 本体', '供 ScreenCaptureKit 读屏'],
    }),
    svgBox({
      x: 280,
      y: 178,
      w: 240,
      h: 72,
      tone: 'warm',
      stripe: true,
      title: '必授权限 2：辅助功能',
      lines: ['授予 Freefall.app 本体', '用于模拟点击与键盘输入'],
    }),
    svgBox({
      x: 536,
      y: 178,
      w: 240,
      h: 72,
      tone: 'warm',
      stripe: true,
      title: '必授权限 3：麦克风',
      lines: ['授予 Freefall.app 本体', '用于 ⌃Space 按住说话'],
    }),
  ].join(''),
});

export const a10Freefall: EditorialBlogInput = {
  id: 'a1000000-2026-4110-8000-000000000010',
  slug: '2026/freefall-macos-voice-screen-agent',
  publishedAt: '2026-12-23T10:01:00+08:00',
  publishedUpdatedAt: '2026-12-28T22:50:00+08:00',
  title: 'Freefall 上手指南：macOS 开源语音屏幕 AI 代理，自由接入任意大模型与商业平替选型',
  summary: '对标 OpenAI Skydive 的 MIT 开源桌面代理 Freefall（40.8k+ Stars）：按住快捷键说话即可读屏并操控键鼠。本文拆解其双层低延迟架构、4 种安全模式、高隐私本地启动命令，以及不想折腾命令行时的开箱即用商业级 Mac 语音工具选型。',
  tags: ['AI', 'macOS', '开源工具', '语音代理'],
  doc: doc(
    p(
      'OpenAI 展示闭源语音屏幕代理 Skydive 后，社区很快给出了开源回应：',
      bold('walidboulanouar/freefall'),
      '（MIT 协议，目前已突破 40.8k+ Stars，持续迭代至 ',
      code('v0.3.x'),
      '）。它的核心交互非常直观——按住 ',
      code('⌃Space'),
      ' 说一句话，它实时读取当前 macOS 屏幕画面、规划动作，并在安全门禁保护下替你移动鼠标、点击和输入。',
    ),
    p('但桌面 GUI 代理最大的痛点从来不是“能不能动”，而是延迟高不高、会不会误点危险按钮、屏幕隐私去哪了，以及普通用户值不值得花时间折腾权限和 API。下面结合最新实测把这些问题一次讲透。'),
    h2('2026.12 实测状态与同类方案速查'),
    p('先看清 Freefall 与闭源桌面代理、以及纯语音输入工具的能力边界（2026.12.28 核验）：'),
    table({
      caption: 'Freefall 与主流语音/桌面代理方案核心差异（2026.12.28 核验）',
      headers: ['方案名称', '授权与签名状态', '模型自由度', '核心交互定位', '使用成本'],
      rows: [
        [
          '**Freefall (`v0.3.x`)**',
          'MIT 开源（无苹果开发者签名，安装脚本自动清隔离标记）',
          '**任意模型**（OpenAI / Claude / Gemini / OpenRouter / 本地 Ollama / ChatGPT Codex 登录态）',
          '**读屏 + 自动操控键鼠执行任务**',
          '软件免费，仅消耗自有 API 额度或本地算力',
        ],
        [
          '**OpenAI Skydive**',
          '官方闭源商业产品',
          '仅限 OpenAI 自有模型',
          '读屏 + 语音操控系统',
          '绑定 ChatGPT Pro 高阶订阅（$100+/月起）',
        ],
        [
          '**HeyClicky**',
          '闭源商业软件',
          '厂商托管后端模型',
          '消费级桌面点击助手',
          '有限免费档 + $20 / $100 月付订阅',
        ],
        [
          '**Wispr Flow（商业平替）**',
          '苹果官方公证签名（Mac / Win / iOS 全端）',
          '内置极速语音与屏幕上下文纠错模型',
          '**不抢鼠标，专攻跨应用极速语音输入与写 Prompt**',
          '免费额度体验 + Pro 订阅（免配 API 开箱即用）',
        ],
      ],
    }),
    h2('原理拆解：为什么响应能像本地软件一样跟手？'),
    diagram(freefallLoopSvg, '图 1：Freefall 画面变帧采集、双层决策与流式安全执行闭环'),
    p('早期开源 Computer-Use 工具普遍慢得没法日常用——每走一步都要全屏截图、传上云端、等大模型思考几秒再吐出坐标。Freefall 把体感延迟压下来，靠的是三层流水线：'),
    ol([
      [bold('ScreenCaptureKit 变帧按需截图 + 本地语音流：'), '底层调用 macOS 原生 ', code('ScreenCaptureKit'), '，只有画面发生实质变化时才抽帧；语音输入支持接入本地 Whisper，省去云端转写往返等待。'],
      [bold('快慢双层大脑（Fast / Slow Brain）分流：'), '像“向下滚动”“切标签”“开终端”这类高频确定性指令由快层在本地 1ms 命中，', bold('完全不调云端模型'), '；复杂跨页操作才唤醒慢层 Planner，并用单行流式动作协议边吐出 ', code('click/type'), ' 边执行。'],
      [bold('Safety Gate 风险拦截与最高优先级人工接管：'), '动作送达无障碍执行器前先过规则校验；执行途中', bold('只要碰一下物理鼠标或键盘，代理立刻暂停让权'), '；连按两次 ', code('Esc'), ' 直接全局急停。'],
    ]),
    h2('四种安全运行模式：从“只看不动”到“自动驾驶”'),
    diagram(freefallModesSvg, '图 2：Freefall 4 种权限梯度模式与 3 项 macOS 必授权限核对'),
    ul([
      [bold('Dry-run（演练模式）：'), '只读屏并在悬浮窗列出打算点击的步骤，', bold('绝不触碰键鼠'), '，适合先测新接入的模型稳不稳。'],
      [bold('Guide（指路模式）：'), '在屏幕上用高亮画圈和箭头标出下一步该点哪里，由你本人完成点击，适合陌生后台导航。'],
      [bold('Background（后台受限模式）：'), '把操作锁死在指定的单个目标窗口内执行，不抢占你前台正在打字的鼠标焦点。'],
      [bold('Drive（全权驾驶模式）：'), '直接接管键鼠连续完成多步任务，遇到删除、提交付款、发外部消息等高危动作自动弹窗等你拍板。'],
    ]),
    h2('1 分钟安全安装与高隐私启动命令（一键复制）'),
    quote('系统与平台提醒：macOS 原生构建仅支持 macOS 14+ 且搭载 Apple Silicon（M1–M4）的机型，不支持老款 Intel Mac；v0.3.0 起已同步推出自带 Python 的 Windows MSI 安装包，Linux AppImage 仍在持续完善中。'),
    codeBlock(
      `# 1. 官方校验安装脚本（内置 SHA256SUMS 校验并自动移除 Gatekeeper 隔离标记）
curl -fsSL https://walidboulanouar.github.io/freefall/install.sh | sh

# 2. 高隐私启动：强制本地 Whisper 识别（仅监听 127.0.0.1），并拉黑密码库与聊天窗口
freefall \\
  --stt whisper-local \\
  --exclude-app com.1password.1password \\
  --exclude-app com.bitwarden.desktop \\
  --exclude-app com.tencent.xinWeChat \\
  --exclude-app ru.keepcoder.Telegram`,
      'bash',
    ),
    h3('必查的 macOS 权限坑点'),
    p('很多人装完发现“能听见说话但点不动屏幕”，99% 是权限给错了对象：打开 ', bold('「系统设置 → 隐私与安全性」'), '，必须确认向 ', bold('Freefall.app 应用本体'), '（而不只是 iTerm2 或系统终端）同时勾选 ', bold('屏幕录制与系统音频录音、辅助功能（Accessibility）、麦克风'), ' 三项权限。'),
    h2('不想折腾命令行和 API？两套开箱即用的商业级方案'),
    p(
      '实话实说，Freefall 非常适合喜欢折腾本地模型和桌面自动化的开发者；但在日常高频写代码、回消息场景里，',
      bold('大多数人真正高频需要的并不是“让 AI 替我点鼠标”（自己点一下才 0.5 秒），而是“按住快捷键说话，瞬间变成排版干净、没有口癖的文字填进 Cursor / Claude / 备忘录里”'),
      '。',
    ),
    p('如果你觉得给未签名开源软件开全盘录屏权限心里不踏实，或懒得维护 API Key，这两类经过苹果公证签名、装上就能直接干活的成熟工具更省时间：'),
    ol([
      [
        bold('只想要极致丝滑的跨应用 AI 语音输入（写长 Prompt 效率翻倍）—— Wispr Flow：'),
        '同样能感知当前活动窗口上下文（识别你在写代码注释、发邮件还是聊即时通讯），自动删掉“嗯、那个”等口水词，且支持中英混排和口头改口纠错；Mac / Windows / iOS 全端同步，免配 API 开箱即用：',
        sponsoredLink('Wispr Flow 官方免费下载与 Pro 体验通道 ↗', AFFILIATE_LINKS.WISPR_FLOW_DUB_URL),
      ],
      [
        bold('想一次性配齐 Mac 生产力与 AI 正版工具箱 —— Setapp / 数码荔枝正版商城：'),
        '刚换 Apple Silicon Mac 时，除了语音与 AI 助手，往往还需要剪贴板历史（Paste）、窗口管理、菜单栏整理与开发辅助工具。重度用户可核算订阅合集是否回本，单买买断软件走国内支付宝渠道即可：',
        sponsoredLink('Setapp 官方入口（单账号畅用 300+ 款正版 Mac / iOS 应用）↗', AFFILIATE_LINKS.SETAPP_IMPACT_URL),
        ' · ',
        sponsoredLink('数码荔枝正版软件商城（支付宝单买常用 Mac 工具）↗', AFFILIATE_LINKS.LIZHI_MAC_AFFILIATE_URL),
      ],
    ]),
    p(italic('透明披露：文中开源项目链接均指向 GitHub 官方源；部分商业替代工具链接可能包含合作伙伴追踪参数，你的入手价格与官网一致，相关收益用于支持向上研究所持续输出实测指南。')),
    h2('官方开源仓库与文档'),
    bookmark({
      url: 'https://github.com/walidboulanouar/freefall',
      title: 'walidboulanouar/freefall',
      description: '40.8k+ Star MIT 开源语音 + 屏幕操作 Agent，支持 MCP 协议、任意大模型、本地 Whisper 与最新 v0.3.x 发行版哈希校验。',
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
