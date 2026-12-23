import { bold, bookmark, code, codeBlock, diagram, doc, h2, p, ul } from '../doc-kit.ts';
import { svgArrow, svgBarRow, svgBox, svgCanvas, svgPanel } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const rsinferKernelSvg = svgCanvas({
  prefix: 'a06-arch',
  height: 344,
  title: 'RSInfer 微内核架构：把「难重建的显存状态」与「常修改的推理逻辑」彻底解耦',
  subtitle: '改调度器、注意力后端或 Triton/CUDA 算子时，权重与 KV 显存池原地不动，避免 1–20 分钟冷重启',
  footer: '形式化保障：4 份 TLA+ 规约（43 个 TLC 配置 + 59 组轨迹回放测试）验证多卡 Epoch 事务提交与零显存残留回滚',
  body: [
    svgPanel({ x: 24, y: 74, w: 356, h: 170, title: '常驻层：State Units（热更新时保留）', tag: '零冷启动', tone: 'teal' }),
    svgBox({ x: 38, y: 108, w: 158, h: 56, tone: 'neutral', title: '模型权重显存', lines: ['如 55GB / 475GiB', '原地常驻 HBM'] }),
    svgBox({ x: 208, y: 108, w: 158, h: 56, tone: 'neutral', title: 'Paged KV 显存池', lines: ['Mamba / SWA 联合', '保留进行中前缀'] }),
    svgBox({ x: 38, y: 174, w: 328, h: 54, tone: 'warm', title: 'NCCL 通信域 & CUDA 上下文', lines: ['不销毁多卡通信组，切换停顿仅 9–11 ms'] }),

    svgArrow({ prefix: 'a06-arch', x1: 380, y1: 158, x2: 418, y2: 158, tone: 'accent', label: '类型化绑定', labelDy: -8 }),

    svgPanel({ x: 420, y: 74, w: 356, h: 170, title: '热替换层：Logic Units（秒级事务 apply）', tag: '可热更', tone: 'accent' }),
    svgBox({ x: 434, y: 108, w: 158, h: 56, tone: 'neutral', title: '调度与准入策略', lines: ['overlap / batching', 'Rung 1–2 秒级生效'] }),
    svgBox({ x: 604, y: 108, w: 158, h: 56, tone: 'neutral', title: '模型前向与算子', lines: ['Triton / FlashInfer', 'CUDA / TileLang'] }),
    svgBox({ x: 434, y: 174, w: 328, h: 54, tone: 'blue', titleSize: 12, bodySize: 10.5, title: '类型化 GPU 绑定（live / address / value）', lines: ['自动算出最小变更集；校验失败自动原子回滚'] }),

    svgBox({
      x: 24,
      y: 258,
      w: 752,
      h: 48,
      tone: 'ink',
      align: 'center',
      title: '不可变微内核（engine/framework.toml）：所有代码补丁、配置开关、sleep/wake 走同一套事务 ChangeSet',
    }),
  ].join(''),
});

const rsinferBenchSvg = svgCanvas({
  prefix: 'a06-bench',
  height: 344,
  title: '实测数据：单次内核热更新 1–5 秒 vs 传统引擎冷重启 1–20 分钟',
  subtitle: '论文 arXiv:2612.05815 在 SM100 上实测：一次 6 小时自主优化会话完成 95 次热更新、0 次重启',
  footer: '注：数据来自 RSInfer 论文与仓库基准（SM100 平台）；重换 55GB 磁盘权重（refit）仍受 I/O 限制约 26.6s',
  body: [
    svgPanel({ x: 24, y: 74, w: 752, h: 168, title: '改一次调度器 / 算子需要等多久？（Qwen3.8-27B · 1×SM100 · 越小越快）', tag: '32×–99× 提速', tone: 'neutral' }),
    svgBarRow({
      x: 40,
      y: 108,
      labelW: 196,
      barMaxW: 410,
      label: 'RSInfer 热切开关 (Rung 1)',
      sub: '0 drain，权重与 KV 全保留',
      value: 1.0,
      max: 105,
      display: '1.00 s',
      tone: 'teal',
    }),
    svgBarRow({
      x: 40,
      y: 150,
      labelW: 196,
      barMaxW: 410,
      label: 'RSInfer 改算子/调度 (Rung 2)',
      sub: '重编译逻辑单元 + 原地复用显存',
      value: 1.54,
      max: 105,
      display: '1.41–1.54 s',
      tone: 'blue',
    }),
    svgBarRow({
      x: 40,
      y: 192,
      labelW: 196,
      barMaxW: 410,
      label: 'SGLang / vLLM 重启重载',
      sub: '进程退出 → 重建 NCCL → 重新载权重',
      value: 100,
      max: 105,
      display: '67–104 s',
      tone: 'accent',
    }),

    svgBox({
      x: 24,
      y: 254,
      w: 242,
      h: 56,
      tone: 'teal',
      align: 'center',
      title: '4×SM100 DeepSeek-V4.1',
      lines: ['475.2 GiB 权重热更中位 5.18s'],
    }),
    svgBox({
      x: 279,
      y: 254,
      w: 242,
      h: 56,
      tone: 'blue',
      align: 'center',
      title: '6 小时 Agent 自主演进',
      lines: ['95 次热更新共 10.7 分钟（0 重启）'],
    }),
    svgBox({
      x: 534,
      y: 254,
      w: 242,
      h: 56,
      tone: 'ochre',
      align: 'center',
      title: '256K AgentX 真实流量',
      lines: ['输出吞吐较基线提升 19%–31.8%'],
    }),
  ].join(''),
});

export const a06Rsinfer: EditorialBlogInput = {
  id: 'a0600000-2026-4106-8000-000000000006',
  slug: '2026/rsinfer-hot-reload-llm-engine',
  publishedAt: '2026-12-23T10:05:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:05:00+08:00',
  title: 'RSInfer 开源解析：把大模型推理引擎「重启 10 分钟」压缩成「热更新 2 秒」',
  summary: '两张图拆解 Apache-2.0 开源微内核推理引擎 RSInfer 的 State/Logic 解耦、TLA+ 事务热更协议与实测数据，以及它相对 vLLM / SGLang 的定位边界。',
  tags: ['AI', '项目'],
  doc: doc(
    p(
      '在 vLLM 或 SGLang 上做算子或调度实验，最耗命的不是写代码，而是',
      bold('每次改完 10 行代码都要重启服务、重建 NCCL、重新把几十到几百 GB 权重读进显存'),
      '——如果让 AI 编程 Agent 自动跑上百轮性能优化，90% 的 GPU 算力都白白烧在冷启动里。',
      bold('RSInfer'),
      '（Apache-2.0，论文 ',
      code('arXiv:2612.05815'),
      '）就是为「自主迭代优化（RSI）」重新设计的热更新 LLM 推理引擎。',
    ),
    h2('核心架构：把「显存状态」和「推理代码」切开'),
    diagram(rsinferKernelSvg, '图 1：RSInfer 不可变微内核将显存 State Units 与可热替 Logic Units 解耦'),
    h2('实测对比：快在哪里，不快在哪里？'),
    diagram(rsinferBenchSvg, '图 2：RSInfer 热更新耗时与传统推理引擎冷重启的实测对比'),
    h2('快速安装与部署命令'),
    codeBlock(
      `# 1. 准备 Python 3.12 环境
uv sync --python 3.12 --extra gpu

# 2. 配置包源并安装模型 + HiCache 特性包到独立工作区
./deploy/bin/rsinfer pkg config set-registry https://github.com/open-agent-infra/RSInfer
./deploy/bin/rsinfer pkg install qwen38 hicache -w ./ws-qwen --mode copy

# 3. 校验包签名与依赖，然后启动服务
./deploy/bin/rsinfer pkg verify -w ./ws-qwen
./deploy/bin/rsinfer serve -w ./ws-qwen`,
      'bash',
    ),
    h2('清醒看待边界：现在适合谁用？'),
    ul([
      [bold('非常适合：'), '做推理引擎算子/调度实验的 Infra 团队，以及用 Coding Agent 自动做 kernel tuning 的科研/压测环境。'],
      [bold('暂不替代 vLLM / SGLang 的场景：'), 'RSInfer 社区仍处早期（约 300+ Stars），且当前定位偏单机协作演进；面向海量异构模型、开箱即用的多机生产集群，vLLM 与 SGLang 仍是更稳的默认选择。'],
    ]),
    h2('官方仓库与论文'),
    bookmark({
      url: 'https://github.com/open-agent-infra/RSInfer',
      title: 'open-agent-infra/RSInfer',
      description: 'Apache-2.0 开源 RSI 原生 LLM 推理引擎，含完整 TLA+ 形式化验证套件与 SM100 基准脚本。',
      tags: 'RSInfer, LLM Infra, 热更新',
    }),
    bookmark({
      url: 'https://arxiv.org/abs/2612.05815',
      title: 'RSInfer Paper (arXiv:2612.05815)',
      description: '详解微内核状态解耦、类型化 GPU 绑定（live / by-address / by-value）与多卡事务热替协议。',
      tags: '论文, TLA+',
    }),
  ),
};
