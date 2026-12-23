import { bold, bookmark, code, codeBlock, diagram, doc, h2, p, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const basaltArchSvg = svgCanvas({
  prefix: 'a07-arch',
  height: 344,
  title: 'Basalt 本地推理管线：榨干 Blackwell NVFP4 硬件算力 + 内存承载超大 MoE',
  subtitle: '放弃对老卡的兼容包袱，直接围绕 sm_120 / sm_121 与 CUDA 13 定制推理内核、混合量化与投机解码',
  footer: '核对版本：jesdga95/basalt v0.11.0（9,497★ · MIT · 2026.12 活跃发布）',
  body: [
    svgPanel({ x: 24, y: 74, w: 224, h: 170, title: '硬件与量化入口', tag: '仅 Blackwell', tone: 'accent' }),
    svgBox({ x: 38, y: 108, w: 196, h: 56, tone: 'neutral', title: 'GPU 架构硬门槛', lines: ['RTX 50 系 (sm_120)', 'DGX / RTX Spark (sm_121)'] }),
    svgBox({ x: 38, y: 174, w: 196, h: 56, tone: 'warm', title: '低比特原生格式', lines: ['NVFP4 原生张量核', 'STQ-Trellis 1.5–4.0 bpw'] }),

    svgArrow({ prefix: 'a07-arch', x1: 248, y1: 158, x2: 282, y2: 158, tone: 'accent' }),

    svgPanel({ x: 284, y: 74, w: 264, h: 170, title: 'Basalt C++ 引擎核心', tag: 'CUDA 13', tone: 'teal' }),
    svgBox({ x: 298, y: 108, w: 236, h: 56, tone: 'neutral', stripe: true, bodySize: 10.5, title: 'MoE 专家混合卸载', lines: ['热层留 VRAM，冷专家放系统 RAM'] }),
    svgBox({ x: 298, y: 174, w: 236, h: 56, tone: 'blue', stripe: true, bodySize: 10.5, title: '内置投机解码 Drafter', lines: ['MTP / DFlash 2 / DSpark / DFly2'] }),

    svgArrow({ prefix: 'a07-arch', x1: 548, y1: 158, x2: 582, y2: 158, tone: 'teal' }),

    svgPanel({ x: 584, y: 74, w: 192, h: 170, title: '应用侧双协议接口', tag: '即插即用', tone: 'blue' }),
    svgBox({ x: 598, y: 108, w: 164, h: 38, tone: 'neutral', align: 'center', title: 'OpenAI 兼容 API' }),
    svgBox({ x: 598, y: 154, w: 164, h: 38, tone: 'neutral', align: 'center', title: 'Anthropic 兼容 API' }),
    svgBox({ x: 598, y: 200, w: 164, h: 32, tone: 'warm', align: 'center', titleSize: 11.5, title: '内置 /docs 调试页' }),

    svgBox({
      x: 24,
      y: 256,
      w: 752,
      h: 52,
      tone: 'warm',
      titleSize: 11.5,
      bodySize: 10.5,
      title: '已支持 12 个主流模型家族',
      lines: ['Qwen4-35B-A3B · DeepSeek-V4.1-Flash · Qwen3.8-27B · Gemma 4 · GLM-5.3-Flash · Mistral 5 Nano 等'],
    }),
  ].join(''),
});

const basaltReqsSvg = svgCanvas({
  prefix: 'a07-req',
  height: 332,
  title: '装前先看硬门槛：Basalt 环境要求与引擎选型矩阵',
  subtitle: '不是通用全卡引擎——非 Blackwell 显卡请直接用 llama.cpp / Ollama / vLLM，免走弯路',
  footer: '排错提示：Ubuntu 22.04（glibc 2.35）无法直接跑预编译包，需源码编译或用容器；Windows 需安装 VC++ v14 运行库',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 34,
      cols: [
        { label: '目标平台', width: 176 },
        { label: '架构 / CUDA 要求', width: 224 },
        { label: '运行前提与坑点', width: 352 },
      ],
      rows: [
        [
          { text: 'Linux x64 (RTX 50 系)', bold: true },
          { text: 'sm_120 · R580+ · CUDA 13', mono: true },
          { text: '预编译包要求 glibc 2.38 + GCC 13（Ubuntu 24.04+）', tone: 'teal' },
        ],
        [
          { text: 'Windows x64 (RTX 50 系)', bold: true },
          { text: 'sm_120 · R580+ · CUDA 13', mono: true },
          { text: 'Win10 1903+，缺 VC++ v14 运行库会静默退出', tone: 'ochre' },
        ],
        [
          { text: 'DGX Spark / GB10', bold: true },
          { text: 'sm_121 · Linux Arm64', mono: true },
          { text: '统一大内存非常适合 MoE 模型免拷贝推理', tone: 'blue' },
        ],
        [
          { text: 'RTX Spark 笔电 (N1X)', bold: true },
          { text: 'sm_121 · Win on Arm', mono: true },
          { text: '需 CUDA 13.4+；同样注意匹配 Arm64 运行库', tone: 'blue' },
        ],
        [
          { text: 'RTX 40 / 30 / Apple M', bold: true },
          { text: '不支持 Basalt', tone: 'accent' },
          { text: '请改用 llama.cpp / Ollama / MLX，无需折腾编译' },
        ],
      ],
    }),
  ].join(''),
});

export const a07Basalt: EditorialBlogInput = {
  id: 'a0700000-2026-4107-8000-000000000007',
  slug: '2026/basalt-blackwell-local-llm-engine',
  publishedAt: '2026-12-23T10:04:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:04:00+08:00',
  title: 'Basalt 本地推理引擎解析：专为 NVIDIA Blackwell 榨干 NVFP4 与 MoE 内存卸载',
  summary: '两张图看懂 9.5k Star 开源引擎 Basalt 的 Blackwell 专属架构、NVFP4/STQ-Trellis 量化、MoE 卸载与 CUDA 13 硬门槛，以及 3 步实操启动命令。',
  tags: ['AI', '项目'],
  doc: doc(
    p(
      '大多数本地推理引擎（llama.cpp、Ollama）为了兼顾十年前的显卡和 Mac，不得不在内核层面做大量折中。',
      bold('Basalt'),
      '（C++ / MIT，9.5k+ Stars，',
      code('v0.11.0'),
      '）反其道而行：',
      bold('只服务 NVIDIA Blackwell（sm_120 / sm_121）'),
      '，把 NVFP4 硬件指令、STQ-Trellis 混合量化、MoE 专家系统内存卸载和内置投机解码全部做到极致，同时直接暴露 OpenAI + Anthropic 双协议接口（Claude Code 可直接接）。',
    ),
    h2('架构一图看懂：它凭什么在 Blackwell 上更快？'),
    diagram(basaltArchSvg, '图 1：Basalt 针对 Blackwell 的 NVFP4 / STQ-Trellis、MoE 卸载与双 API 推理管线'),
    h2('先核对硬门槛，避免白下载'),
    diagram(basaltReqsSvg, '图 2：Basalt 四类支持平台的驱动、CUDA 13 与系统运行库要求'),
    h2('3 步快速启动（预编译包）'),
    codeBlock(
      `# 1. 解压 Release 压缩包，在含 pyproject.toml 的目录创建推理服务环境
cd basalt-v0.11.0-linux-x64
uv sync

# 2. 先跑硬件与 CUDA 13 自检（必做）
bin/basalt doctor

# 3. 下载支持的模型权重后启动 OpenAI + Anthropic 兼容服务
hf download <repo-id> --local-dir ./models/demo
bin/basalt serve --config basalt_config.json`,
      'bash',
    ),
    ul([
      [bold('内存规划：'), '跑大模型（如 ', code('DeepSeek-V4.1-Flash'), ' 或 ', code('Qwen4-35B-A3B'), '）时，显存装不下全部专家没关系，但务必保证', bold('主机系统 RAM 足够容纳卸载出去的 MoE 专家权重'), '。'],
      [bold('自检优先：'), '只要 ', code('bin/basalt doctor'), ' 报错，先核对 NVIDIA R580+ 驱动和系统里是否装了 CUDA 13（运行时动态加载 ', code('cuBLAS 13'), '）。'],
    ]),
    h2('官方仓库与文档'),
    bookmark({
      url: 'https://github.com/jesdga95/basalt',
      title: 'jesdga95/basalt',
      description: '9.5k+ Star 开源本地 LLM 推理引擎，专为 NVIDIA Blackwell（RTX 50 系 / DGX Spark）优化。',
      tip: '务必从 Releases 下载完整压缩包，不要从 main 分支零散拷文件混用版本。',
      tags: 'Basalt, Blackwell, NVFP4',
    }),
    bookmark({
      url: 'https://basaltllm.com',
      title: 'Basalt 官方网站与模型支持列表',
      description: '查看最新支持的 12 个模型家族、STQ-Trellis 量化包说明与平台实测文档。',
      tags: '官方文档, 本地大模型',
    }),
  ),
};
