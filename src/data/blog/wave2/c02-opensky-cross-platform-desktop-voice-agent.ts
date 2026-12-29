import { bold, bookmark, code, codeBlock, diagram, doc, h2, link, p, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const openskyPickSvg = svgCanvas({
  prefix: 'c02-pick',
  height: 316,
  title: '安装前先认准仓库：同名 Opensky 与桌面代理选型',
  subtitle: 'GitHub 上有两个同名 opensky 仓库，权限极高（录屏+键鼠），下载前务必核对 Owner 与 SHA-256',
  footer: '一句话选型：Win/Linux 或要双端公证签名选 saadkamal/opensky · 纯 Mac 极客追求流式双模型选 Freefall',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 38,
      cols: [
        { label: '项目仓库', width: 204 },
        { label: '星标与签名状态', width: 196, align: 'center' },
        { label: '核心定位与适用平台', width: 352 },
      ],
      rows: [
        [
          { text: 'saadkamal/opensky', bold: true, mono: true },
          { text: '9.5k+★ · Mac公证/Win签名', tone: 'teal' },
          { text: '主流首选：内置 1.9G 离线包，通吃 Mac/Win/Linux' },
        ],
        [
          { text: 'walidboulanouar/freefall', bold: true, mono: true },
          { text: '40.8k+★ · 脚本清隔离标', tone: 'blue' },
          { text: 'Mac 极客首选：快慢双模型边说边点 + 4 档沙盒' },
        ],
        [
          { text: 'Abhishek764/opensky', bold: true, mono: true },
          { text: '~150★ · Python+Electron', tone: 'ochre' },
          { text: '同期社区同名小库 (v0.3)，适合读源码做二开' },
        ],
        [
          { text: 'OpenAI Skydive', bold: true },
          { text: '官方闭源 · 绑高阶订阅', tone: 'accent' },
          { text: '仅限 ChatGPT Mac 付费版，禁接自有 API 与本地模型' },
        ],
      ],
    }),
  ].join(''),
});

const openskyArchSvg = svgCanvas({
  prefix: 'c02-arch',
  height: 326,
  title: 'Opensky (saadkamal/opensky) 跨平台语音控屏管线',
  subtitle: '通过控件编号对齐降低高分屏误触，支持纯本机 1.9GB 私有模型或任意云端/本地 API',
  footer: '核对版本：v0.9.19（MIT · 支持 macOS Apple Silicon / Windows x64 与 ARM / Linux X11 & Wayland）',
  body: [
    svgPanel({ x: 24, y: 74, w: 196, h: 162, title: '1. 语音与读屏', tag: '本机转写', tone: 'warm' }),
    svgBox({
      x: 36,
      y: 106,
      w: 172,
      h: 52,
      tone: 'neutral',
      align: 'center',
      titleSize: 12,
      bodySize: 10.5,
      title: '麦克风 / 悬浮输入栏',
      lines: ['Mac/Win 开箱自带语音'],
    }),
    svgBox({
      x: 36,
      y: 168,
      w: 172,
      h: 52,
      tone: 'neutral',
      align: 'center',
      titleSize: 12,
      bodySize: 10.5,
      title: '截屏 + 控件编号对齐',
      lines: ['Numbered Controls 防点偏'],
    }),

    svgArrow({ prefix: 'c02-arch', x1: 220, y1: 155, x2: 254, y2: 155, tone: 'ink' }),

    svgPanel({ x: 256, y: 74, w: 280, h: 162, title: '2. 四选一模型路由', tag: '可纯离线', tone: 'blue' }),
    svgBox({
      x: 268,
      y: 106,
      w: 256,
      h: 52,
      tone: 'teal',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '本机私有模式（1.9 GB 一次性包）',
      lines: ['语音与画面全程不出本机（含 Win ARM）'],
    }),
    svgBox({
      x: 268,
      y: 168,
      w: 256,
      h: 52,
      tone: 'neutral',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: 'ChatGPT / API Key / 本地服务',
      lines: ['接 DeepSeek / Gemini / Ollama'],
    }),

    svgArrow({ prefix: 'c02-arch', x1: 536, y1: 155, x2: 570, y2: 155, tone: 'teal' }),

    svgPanel({ x: 572, y: 74, w: 204, h: 162, title: '3. 三端执行器', tag: '已公证签名', tone: 'accent' }),
    svgBox({
      x: 584,
      y: 106,
      w: 180,
      h: 52,
      tone: 'neutral',
      titleSize: 12,
      bodySize: 10.5,
      title: 'macOS + Windows',
      lines: ['Apple 公证 · Win 签名包'],
    }),
    svgBox({
      x: 584,
      y: 168,
      w: 180,
      h: 52,
      tone: 'ochre',
      titleSize: 12,
      bodySize: 10.5,
      title: 'Linux X11 / Wayland',
      lines: ['适配 GNOME 与 Hyprland'],
    }),

    svgBox({
      x: 24,
      y: 250,
      w: 752,
      h: 38,
      tone: 'warm',
      align: 'center',
      titleSize: 11.5,
      title: '零账号自检：向导点 Decide later → 悬浮栏敲 label Hello（屏幕标字）与 open downloads（开下载夹）',
    }),
  ].join(''),
});

const openskySafeSvg = svgCanvas({
  prefix: 'c02-safe',
  height: 258,
  title: '装完必核对的三条隐私与环境防线',
  subtitle: '花 30 秒检查语音流向、自动更新与多屏设置，避免敏感音频外发或后台跑流量',
  footer: '设置路径：Settings → Voice 查音频接收方 · Settings → More → Updates 管后台静默更新',
  body: [
    svgBox({
      x: 24,
      y: 80,
      w: 238,
      h: 132,
      tone: 'accent',
      badge: '隐私第一',
      titleSize: 12.5,
      bodySize: 10.5,
      title: '1. 分清两种语音去向',
      lines: ['默认语音在本机离线转文字', '但开 Live 实时对话会传云端', '开口前查 Settings → Voice'],
    }),
    svgBox({
      x: 281,
      y: 80,
      w: 238,
      h: 132,
      tone: 'ochre',
      badge: '流量控制',
      titleSize: 12.5,
      bodySize: 10.5,
      title: '2. 留意每日静默下载',
      lines: ['默认每天后台拉 GitHub 新包', 'Win 约 160MB / Mac 约 320MB', '热点网络建议先关自动更新'],
    }),
    svgBox({
      x: 538,
      y: 80,
      w: 238,
      h: 132,
      tone: 'blue',
      badge: 'Linux 必看',
      titleSize: 12.5,
      bodySize: 10.5,
      title: '3. Wayland 与多屏约束',
      lines: ['GNOME 需批准 Portal 弹窗', 'Hyprland / Sway 仅限单显示器', 'Linux 语音需自行挂载 Whisper'],
    }),
  ].join(''),
});

export const c02Opensky: EditorialBlogInput = {
  id: 'c0200000-2026-4202-8000-000000000002',
  slug: '2026/opensky-cross-platform-desktop-voice-agent',
  publishedAt: '2026-12-29T10:15:00+08:00',
  publishedUpdatedAt: '2026-12-29T10:15:00+08:00',
  title: 'Opensky 开源桌面语音代理图解与避坑',
  summary: '三张图看清 9.5k+ Star 跨平台桌面语音代理 Opensky（saadkamal/opensky）：与同名仓库 Abhishek764/opensky 和 Freefall 的选型辨析、1.9GB 纯离线架构，以及语音隐私与后台更新避坑。',
  tags: ['AI', '开源工具', '语音代理', '跨平台'],
  doc: doc(
    p(
      'OpenAI 推出仅限 Mac 高阶订阅的桌面代理 Skydive 后，Windows 与 Linux 用户最常找的开源平替就是 ',
      bold('Opensky'),
      '。动手安装前先避开第一个坑：',
      bold('GitHub 上有两个同名 opensky 仓库'),
      '，社区在用的 9.5k+ Star 主流公证签名版是 ',
      code('saadkamal/opensky'),
      '。',
    ),
    h2('1. 先认准仓库：同名库与竞品选型'),
    diagram(openskyPickSvg, '图 1：两个同名 Opensky 仓库与 Freefall / OpenAI Skydive 一眼对比'),
    p(
      '纯 Mac 用户如果更看重「快慢双模型流式点击 + 四档安全放权沙盒」，可以直接看 ',
      link('Freefall 上手指南', '/blog/2026/freefall-macos-voice-screen-agent', true),
      '；需要 ',
      bold('Windows（含 ARM）、Linux（Wayland / Hyprland）或免折腾双端签名包'),
      '，选 ',
      code('saadkamal/opensky'),
      '。',
    ),
    h2('2. 架构图解：为什么既能纯离线又点得准？'),
    diagram(openskyArchSvg, '图 2：Opensky 控件编号读屏、四选一模型路由与三端执行管线'),
    h2('3. 装完必查：三条隐私与运维防线'),
    diagram(openskySafeSvg, '图 3：语音外发核查、后台更新流量与 Linux 单屏限制'),
    h2('4. 校验安装与本地模型联动'),
    codeBlock(
      `# 1. 下载后先核对官方 SHA-256（以 Linux AppImage v0.9.19 为例）
sha256sum -c SHA256SUMS --ignore-missing
chmod +x Opensky-0.9.19-linux-x64.AppImage

# 放在用户可写目录运行（便于后续自更新）
mkdir -p ~/Applications && mv Opensky-0.9.19-linux-x64.AppImage ~/Applications/
~/Applications/Opensky-0.9.19-linux-x64.AppImage

# 2. 零账号本机自检（首次向导选 Decide later，在悬浮栏输入）：
#    label Hello      -> 屏幕中央打出浮层标签
#    open downloads   -> 直接打开系统下载目录`,
      'bash',
      { label: '校验与零账号本机自检' },
    ),
    ul([
      [bold('对接本地或免费云端算力：'), '除了内置 `1.9 GB` 离线模型，你也可以在「Connect your own server」里填本机 Ollama / ', link('FLYX 推理引擎', '/blog/2026/flyx-zero-dependency-local-llm-engine', true), ' 地址，或从 ', link('福利栏目（/deals）', '/deals', true), ' 领官方免费 DeepSeek / Gemini API 额度填入。'],
    ]),
    h2('官方仓库链接'),
    bookmark({
      url: 'https://github.com/saadkamal/opensky',
      title: 'saadkamal/opensky（主流 9.5k+★ 跨平台公证签名版）',
      description: '支持 macOS、Windows 与 Linux 的 MIT 开源语音桌面代理，内置 1.9GB 离线私有模型选项。',
      tip: 'Windows 用户安装时请保持系统 Smart App Control 开启。',
      tags: 'Opensky, 跨平台, 桌面代理',
    }),
    bookmark({
      url: 'https://github.com/Abhishek764/opensky',
      title: 'Abhishek764/opensky（社区 Python + Electron 同名库）',
      description: '基于 Python JSON-lines 引擎与 Electron 悬浮层的轻量开源桌面代理源码实现。',
      tags: 'Python, Electron, 二开参考',
    }),
  ),
};
