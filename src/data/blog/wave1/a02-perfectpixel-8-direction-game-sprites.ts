import { bold, bookmark, code, diagram, doc, h2, link, p, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const threeToolMapSvg = svgCanvas({
  prefix: 'a02-map',
  height: 364,
  title: 'AI 2D 游戏素材三条开源路线：什么时候用哪个工具？',
  subtitle: '同一需求拆成三段：角色八向动画（PerfectPixel）、精细可控像素（Codixel）、场景外绘与瓦片（Image-Extender）',
  footer: '星标数据核对于 2026.12.23 · 三个项目均为 MIT 开源，均支持自备 API Key（BYOK）',
  body: [
    svgBox({
      x: 24,
      y: 76,
      w: 236,
      h: 126,
      tone: 'accent',
      stripe: true,
      badge: '675★ · Go + Wails 桌面端',
      title: 'PerfectPixel Studio',
      lines: [
        '• 一张角色图 → 8 向精灵表',
        '• 内置 100 个游戏动作预设',
        '• 生成 5 向 + 3 向水平镜像',
        '• 导出 PNG + 清单 / Aseprite',
      ],
    }),
    svgBox({
      x: 282,
      y: 76,
      w: 236,
      h: 126,
      tone: 'teal',
      stripe: true,
      badge: '539★ · Claude Code Skill',
      title: 'Codixel',
      lines: [
        '• 让 Claude 写代码拼装而非手绘',
        '• 先写可动骨骼，再落像素风格',
        '• 严格约束抖动/色相偏移/描边',
        '• 适合强一致性、不对称主角',
      ],
    }),
    svgBox({
      x: 540,
      y: 76,
      w: 236,
      h: 126,
      tone: 'blue',
      stripe: true,
      badge: '1,134★ · 浏览器纯前端',
      title: 'Image-Extender',
      lines: [
        '• OpenRouter + Gemini 无缝外绘',
        '• 泊松融合（Poisson）消除接缝',
        '• 5 模式：外绘/视差/瓦片/精灵/道具',
        '• 每次出 3 候选 + AI 美术总监质检',
      ],
    }),

    svgTable({
      x: 24,
      y: 218,
      headerH: 28,
      rowH: 29,
      cols: [
        { label: '游戏资产需求', width: 176 },
        { label: '首选工具', width: 158, align: 'center' },
        { label: '最容易踩的坑（看图避雷）', width: 418 },
      ],
      rows: [
        [
          { text: '快速出俯视角 8 向原型', bold: true },
          { text: 'PerfectPixel', tone: 'accent' },
          { text: '左右镜像会翻转持剑手/帽徽；第 6→1 帧重合度过高会顿挫' },
        ],
        [
          { text: '严格像素网格 + 不对称装备', bold: true },
          { text: 'Codixel', tone: 'teal' },
          { text: '不能直接让模型凭空手绘，必须给授权参考图 + 逐帧人工验收' },
        ],
        [
          { text: '平台视差背景 / 无缝瓦片', bold: true },
          { text: 'Image-Extender', tone: 'blue' },
          { text: '仅浏览器直连 OpenRouter，注意切好选区再让泊松融合收边' },
        ],
      ],
    }),
  ].join(''),
});

const workflowOrderSvg = svgCanvas({
  prefix: 'a02-wf',
  height: 330,
  title: '为什么 AI 直接画像素容易翻车？对比两条生成管线',
  subtitle: 'Codixel 的核心洞见：Claude Code 不是画师而是程序员，多部件角色必须「先搭骨骼再画像素」',
  footer: '技巧：先在下方交互实验室测出镜像与末帧问题，再用 Codixel / Image-Extender 补齐生产资产',
  body: [
    // Pipeline A: PerfectPixel 5+3
    svgPanel({ x: 24, y: 74, w: 752, h: 102, title: '路线 1：PerfectPixel 图像生成 + 5 生成 3 镜像', tag: '快 · 适合原型', tone: 'warm' }),
    svgBox({ x: 38, y: 104, w: 146, h: 58, tone: 'neutral', align: 'center', title: '单张站姿底图', lines: ['无字、无投影、', '手臂留空隙'] }),
    svgArrow({ prefix: 'a02-wf', x1: 184, y1: 133, x2: 214, y2: 133, tone: 'ink' }),
    svgBox({ x: 216, y: 104, w: 162, h: 58, tone: 'accent', align: 'center', title: 'AI 画 5 个原始方向', lines: ['正/背/右/右上/右下', '单向失败最多重试 3 轮'] }),
    svgArrow({ prefix: 'a02-wf', x1: 378, y1: 133, x2: 408, y2: 133, tone: 'accent' }),
    svgBox({ x: 410, y: 104, w: 162, h: 58, tone: 'ochre', align: 'center', title: '水平镜像补 3 向', lines: ['左/左上/左下直接翻转', '不对称物件需拆层修正'] }),
    svgArrow({ prefix: 'a02-wf', x1: 572, y1: 133, x2: 602, y2: 133, tone: 'teal' }),
    svgBox({ x: 604, y: 104, w: 158, h: 58, tone: 'teal', align: 'center', title: '48 帧图集导出', lines: ['PNG + manifest.json', '英文代号防覆盖'] }),

    // Pipeline B: Codixel 6-step code-driven
    svgPanel({ x: 24, y: 190, w: 752, h: 106, title: '路线 2：Codixel 写代码驱动像素动画（6 步闭环）', tag: '稳 · 像素级可控', tone: 'teal' }),
    svgBox({ x: 38, y: 222, w: 112, h: 60, tone: 'neutral', align: 'center', title: '1. 真参考图', lines: ['绝不盲写', '先看授权图'] }),
    svgArrow({ prefix: 'a02-wf', x1: 150, y1: 252, x2: 170, y2: 252, tone: 'teal' }),
    svgBox({ x: 172, y: 222, w: 122, h: 60, tone: 'neutral', align: 'center', title: '2. 先搭骨骼', lines: ['多部件先动', '单图可后绑'] }),
    svgArrow({ prefix: 'a02-wf', x1: 294, y1: 252, x2: 314, y2: 252, tone: 'teal' }),
    svgBox({ x: 316, y: 222, w: 132, h: 60, tone: 'blue', align: 'center', title: '3. 代码像素化', lines: ['边界才抖动', '色相偏移+描边'] }),
    svgArrow({ prefix: 'a02-wf', x1: 448, y1: 252, x2: 468, y2: 252, tone: 'teal' }),
    svgBox({ x: 470, y: 222, w: 136, h: 60, tone: 'ochre', align: 'center', title: '4. 逐帧人工审', lines: ['拒绝托管不管', '每帧过眼纠偏'] }),
    svgArrow({ prefix: 'a02-wf', x1: 606, y1: 252, x2: 626, y2: 252, tone: 'teal' }),
    svgBox({ x: 628, y: 222, w: 134, h: 60, tone: 'neutral', align: 'center', title: '5. 进场景验收', lines: ['叠上视差背景', '进引擎联调'] }),
  ].join(''),
});

export const a02PerfectPixel: EditorialBlogInput = {
  id: 'a0200000-2026-4102-8000-000000000002',
  slug: '2026/perfectpixel-8-direction-game-sprites',
  publishedAt: '2026-12-23T10:09:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:09:00+08:00',
  title: 'AI 一键生成游戏角色 8 向动画与像素素材实战（PerfectPixel + Codixel + Image-Extender）',
  summary: '两张图讲清 AI 2D 游戏素材三条开源路线，并完整保留 PerfectPixel 八向镜像交互演示、6 帧走路样片逐帧对比、Godot 4 示例下载与本地精灵图检查器。',
  tags: ['游戏开发', 'AI', '项目'],
  interactiveGuide: 'perfect-pixel',
  doc: doc(
    p(
      '独立游戏做 2D 素材最花时间的不是画第一张图，而是',
      bold('让角色 8 个方向都走顺、像素风格不飘、场景瓦片无缝拼接'),
      '。这篇把三个热门 MIT 开源项目放到同一条管线里对照，并直接附上 ',
      link('下方八向镜像与 6 帧走路交互实验室 ↓', '#interactive-lab', true),
      '。',
    ),
    h2('一图选型：PerfectPixel / Codixel / Image-Extender'),
    diagram(threeToolMapSvg, '图 1：三类开源 AI 游戏素材工具的定位、优势与避坑点'),
    h2('两条核心管线：图像生成 vs 代码驱动'),
    diagram(workflowOrderSvg, '图 2：PerfectPixel「5 生成 + 3 镜像」与 Codixel「先骨骼后像素」流程对比'),
    ul([
      [bold('PerfectPixel（角色快出原型）：'), '先锁定正面 ', code('south'), ' 走路 6 帧再扩 8 向。因为左侧 3 个方向靠镜像生成，帽子字母或单手持剑会被翻转；同时实测官方 ', code('walk.gif'), ' 第 6→1 帧轮廓重合高达 ', bold('93.8%'), '，会产生明显顿挫。'],
      [bold('Codixel（精细像素动画）：'), '它是给 Claude Code 用的像素技能包，核心原则是', bold('先建骨骼再上像素'), '、只在颜色交界处使用抖动（dither），并要求开发者逐帧审查而不是一句“帮我画好”就撒手。'],
      [bold('Image-Extender（背景与无缝瓦片）：'), '纯前端接入 OpenRouter + Gemini，用泊松融合（Poisson blending）抹平外绘接缝，内置 5 个工作室模式（外绘、视差背景、自动瓦片、精灵、道具），每次生成 3 个变体并带 AI 美术总监自检。'],
    ]),
    h2('三个项目官方仓库'),
    bookmark({
      url: 'https://github.com/gykim80/perfectpixel-studio',
      title: 'gykim80/perfectpixel-studio',
      description: 'Go + Wails + React 桌面工具，内置 100 个动作预设，生成 8 向角色精灵表并导出 Godot / Aseprite 清单。',
      tip: '角色名务必用纯英文或数字，避免导出的文件名被过滤成同名 character。',
      tags: 'PerfectPixel, 精灵表, MIT',
    }),
    bookmark({
      url: 'https://github.com/mankidev/codixel',
      title: 'mankidev/codixel',
      description: '面向 Claude Code 的像素艺术与动画工作流 Skill，强调代码拼装、先骨后像素与逐帧品控。',
      tip: '适合做不对称主角、严格网格对齐与定制像素特效。',
      tags: 'Codixel, Claude Code, 像素风',
    }),
    bookmark({
      url: 'https://github.com/boona13/image-extender',
      title: 'boona13/image-extender',
      description: '开源浏览器端 AI 外绘与游戏场景工作台，泊松无缝拼接 + 5 种游戏资产模式。',
      tip: '填入自己的 OpenRouter Key 即可直跑，适合补齐视差背景与平台瓦片。',
      tags: 'Image-Extender, 瓦片, Gemini',
    }),
  ),
};
