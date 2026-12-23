import { bold, bookmark, code, diagram, doc, h2, ol, p, quote, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const linkSwiftFlowSvg = svgCanvas({
  prefix: 'a03-flow',
  height: 316,
  title: 'LinkSwift 工作原理：只取合法直链，不破解服务端限速',
  subtitle: '脚本运行在已登录的浏览器会话中，调用网盘公开 Web 接口拿下载地址与鉴权头，再交给专业下载器',
  footer: '注意：网盘服务端对单连接/非会员账户的限速策略由网盘决定，LinkSwift 仅解决「客户端强制下载与取链」问题',
  body: [
    svgPanel({ x: 24, y: 74, w: 468, h: 132, title: '浏览器内（Tampermonkey / ScriptCat）', tag: '已登录会话', tone: 'warm' }),
    svgBox({ x: 38, y: 108, w: 126, h: 82, tone: 'neutral', align: 'center', title: '9 大网盘网页', lines: ['勾选文件/目录', '注入「下载助手」', '按钮'] }),
    svgArrow({ prefix: 'a03-flow', x1: 164, y1: 149, x2: 194, y2: 149, tone: 'ink' }),
    svgBox({ x: 196, y: 108, w: 134, h: 82, tone: 'teal', align: 'center', title: 'LinkSwift 脚本', lines: ['复用当前 Cookie', '调用网盘公开接口', '解析真实直链'] }),
    svgArrow({ prefix: 'a03-flow', x1: 330, y1: 149, x2: 360, y2: 149, tone: 'teal' }),
    svgBox({ x: 362, y: 108, w: 118, h: 82, tone: 'blue', align: 'center', title: '拼装鉴权头', lines: ['URL + UA', 'Referer/Cookie', 'RPC 载荷'] }),

    svgArrow({ prefix: 'a03-flow', x1: 492, y1: 149, x2: 534, y2: 149, tone: 'accent', label: '推送', labelDy: -8 }),

    svgPanel({ x: 536, y: 74, w: 240, h: 132, title: '本地专业下载器', tag: '多线程/断点续传', tone: 'accent' }),
    svgBox({ x: 550, y: 106, w: 212, h: 42, tone: 'neutral', title: 'Aria2 / Motrix（推荐）', lines: ['自动带入 UA / Cookie，免手填'] }),
    svgBox({ x: 550, y: 154, w: 212, h: 40, tone: 'neutral', title: 'IDM / ABDM / cURL', lines: ['粘贴直链 + 指定 User-Agent'] }),

    svgBox({
      x: 24,
      y: 222,
      w: 752,
      h: 54,
      tone: 'ochre',
      stripe: true,
      title: '能力边界提醒（官方 README 明确声明）',
      lines: ['• 不绕过、不破解网盘服务器限速；速度上限仍取决于账号等级、网盘分片策略与当前线路。'],
    }),
  ].join(''),
});

const nineDrivesSvg = svgCanvas({
  prefix: 'a03-grid',
  height: 360,
  title: 'LinkSwift 支持的 9 大网盘与安装渠道避坑对照',
  subtitle: 'v1.1.3 稳定版覆盖 8 大网盘，v1.1.4 金丝雀版新增光鸭网盘；只认 GitHub / ScriptCat / OpenUserJS',
  footer: '核对版本：hmjz100/LinkSwift（44.1k★ · AGPL-3.0 · 2026.12 活跃维护）',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 30,
      cols: [
        { label: '网盘', width: 132 },
        { label: '版本支持', width: 112, align: 'center' },
        { label: '推荐对接方式', width: 162, align: 'center' },
        { label: '实操注意点', width: 346 },
      ],
      rows: [
        [
          { text: '百度网盘', bold: true },
          { text: 'v1.1.3+', tone: 'teal' },
          { text: 'Aria2 / Motrix', tone: 'blue' },
          { text: '必须保持 UA 与脚本一致，否则容易 403 拒绝' },
        ],
        [
          { text: '阿里云盘 / 123云盘', bold: true },
          { text: 'v1.1.3+', tone: 'teal' },
          { text: '直链 / IDM / Aria2', tone: 'blue' },
          { text: '链接带短时效签名，拿链后尽快拉起下载' },
        ],
        [
          { text: '夸克 / UC / 迅雷', bold: true },
          { text: 'v1.1.3+', tone: 'teal' },
          { text: 'Aria2 RPC 推送', tone: 'blue' },
          { text: '大文件依赖携带完整 Cookie，推荐走 RPC 免复制' },
        ],
        [
          { text: '移动云盘 / 天翼云盘', bold: true },
          { text: 'v1.1.3+', tone: 'teal' },
          { text: '直链 / Motrix', tone: 'blue' },
          { text: '本身限速较少，搭配直链体验最接近满速' },
        ],
        [
          { text: '光鸭网盘', bold: true },
          { text: 'v1.1.4 预览', tone: 'ochre' },
          { text: 'dev 分支金丝雀版', tone: 'warm' },
          { text: '需安装 dev 分支脚本，稳定版暂未合入' },
        ],
      ],
    }),
    svgBox({
      x: 24,
      y: 266,
      w: 368,
      h: 58,
      tone: 'teal',
      stripe: true,
      title: '官方唯一可信安装源',
      lines: ['GitHub raw · ScriptCat #1604 · OpenUserJS'],
    }),
    svgBox({
      x: 408,
      y: 266,
      w: 368,
      h: 58,
      tone: 'accent',
      stripe: true,
      title: '警惕 GreasyFork 仿冒与收费二次打包',
      lines: ['作者已公开提示 GreasyFork 上存在刷屏盗版脚本，勿乱装'],
    }),
  ].join(''),
});

export const a03LinkSwift: EditorialBlogInput = {
  id: 'a0300000-2026-4103-8000-000000000003',
  slug: '2026/linkswift-cloud-drive-direct-download',
  publishedAt: '2026-12-23T10:08:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:08:00+08:00',
  title: '网盘直链下载助手 LinkSwift：支持 9 大网盘的开源原理与使用指南',
  summary: '两张图讲清 44k Star 开源脚本 LinkSwift 的取链原理、9 大网盘适配差异、Aria2/Motrix 一键推送配置与防假冒渠道避坑要点。',
  tags: ['清单', '开源工具'],
  doc: doc(
    p(
      bold('LinkSwift'),
      '（GitHub 44k+ Stars，AGPL-3.0 协议）是经典项目「网盘直链下载助手」的活跃开源分支，让你不必安装臃肿的各家网盘桌面客户端，就能在浏览器里直接拿到文件直链并推送给 IDM、Aria2、Motrix 或 ABDM 下载。',
    ),
    h2('原理一图看懂：它到底做了什么？'),
    diagram(linkSwiftFlowSvg, '图 1：LinkSwift 在浏览器会话内解析直链并向本地下载器推送鉴权信息的流程'),
    quote('不要被自媒体标题误导：作者在仓库首页明确说明，LinkSwift 只调用公开接口获取合法直链，不会也不能破解网盘服务端限速。'),
    h2('9 大网盘适配差异与官方安全安装源'),
    diagram(nineDrivesSvg, '图 2：9 大网盘支持情况、推荐下载器对接方式与安装源安全核对'),
    h2('3 分钟上手步骤（推荐 ScriptCat + Motrix）'),
    ol([
      [bold('安装脚本管理器：'), '浏览器安装 ', bold('ScriptCat（脚本猫）'), ' 或 Tampermonkey（篡改猴）。'],
      [bold('只从官方源装脚本：'), '优先通过下方 GitHub 或 ScriptCat 1604 号页面安装正式版（', code('v1.1.3'), '）；需要光鸭网盘再装 ', code('dev'), ' 分支金丝雀版（', code('v1.1.4'), '）。'],
      [bold('对接 Motrix / Aria2：'), '打开本地 Motrix（默认 RPC 地址 ', code('http://127.0.0.1:16800/jsonrpc'), '），在网盘网页勾选文件 → 点「下载助手」→「推送到 Aria2」，脚本会自动带入必需的 UA 与 Cookie，省去手工配置。'],
    ]),
    h2('常见报错速查'),
    ul([
      [bold('下载器报 403 / 链接立刻失效：'), '90% 是 User-Agent 未按脚本要求设置，或直链超时过期；改用 Aria2/Motrix RPC 推送可一次性解决。'],
      [bold('重度跨网盘归档用户：'), '如果经常需要多网盘聚合挂载或给 NAS 定时同步，长期更推荐直接搭 ', bold('AList / OpenList'), '，而不是长期依赖浏览器脚本。'],
    ]),
    h2('官方仓库与安全入口'),
    bookmark({
      url: 'https://github.com/hmjz100/LinkSwift',
      title: 'hmjz100/LinkSwift（GitHub 官方仓库）',
      description: '44k+ Star 开源网盘直链下载助手，含正式版 main 与金丝雀版 dev 安装入口及更新日志。',
      tip: '安装脚本前先核对仓库地址为 hmjz100/LinkSwift，避开不明第三方打包版。',
      tags: 'LinkSwift, 开源, AGPL-3.0',
    }),
    bookmark({
      url: 'https://scriptcat.org/zh-CN/script-show-page/1604',
      title: 'ScriptCat 官方发布页（#1604）',
      description: '作者维护的 ScriptCat 同步发布页，国内访问稳定且支持自动更新。',
      tags: '脚本猫, 官方源',
    }),
    bookmark({
      url: 'https://motrix.app/',
      title: 'Motrix 开源下载器',
      description: '内置 Aria2 内核的跨平台开源下载器，和 LinkSwift RPC 推送开箱即用。',
      tags: 'Aria2, 下载器',
    }),
  ),
};
