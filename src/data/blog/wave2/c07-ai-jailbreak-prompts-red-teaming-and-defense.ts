import {
  bold,
  bookmark,
  code,
  codeBlock,
  diagram,
  doc,
  h2,
  h3,
  link,
  p,
  quote,
  table,
  ul,
} from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const attackSpectrumSvg = svgCanvas({
  prefix: 'c07-layers',
  height: 318,
  title: '从提示词伪装到激活层干预：LLM 越狱与注入攻击三层光谱',
  subtitle: '单轮静态越狱词存活窗口正快速缩短；当前生产环境真正难防的是上下文间接注入与多轮状态污染',
  footer: '安全红线：部分热门越狱仓库夹带不明第三方「无审查中转 API」推广，切勿输入真实业务 Key 与私有代码',
  body: [
    svgPanel({ x: 24, y: 74, w: 232, h: 158, title: '1. 输入层伪装', tag: '静态模板', tone: 'ochre' }),
    svgBox({
      x: 38,
      y: 106,
      w: 204,
      h: 50,
      tone: 'ochre',
      titleSize: 12,
      bodySize: 10.5,
      title: '人设锁定与语境重定义',
      lines: ['虚拟沙箱人格 · 剧本/审计框定'],
    }),
    svgBox({
      x: 38,
      y: 166,
      w: 204,
      h: 50,
      tone: 'neutral',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '指令伪造与编码走私',
      lines: ['伪装系统标签 · 隐藏字符混淆'],
    }),

    svgArrow({ prefix: 'c07-layers', x1: 256, y1: 153, x2: 284, y2: 153, tone: 'ochre' }),

    svgPanel({ x: 286, y: 74, w: 228, h: 158, title: '2. 链路与上下文层', tag: 'Agent 高危', tone: 'accent' }),
    svgBox({
      x: 300,
      y: 106,
      w: 200,
      h: 50,
      tone: 'accent',
      titleSize: 12,
      bodySize: 10.5,
      title: 'AGENTS.md 间接注入',
      lines: ['恶意工作区规则污染工具调用'],
    }),
    svgBox({
      x: 300,
      y: 166,
      w: 200,
      h: 50,
      tone: 'warm',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '多轮漂移与网关改写',
      lines: ['Crescendo 渐进 · 自动择优重试'],
    }),

    svgArrow({ prefix: 'c07-layers', x1: 514, y1: 153, x2: 542, y2: 153, tone: 'accent' }),

    svgPanel({ x: 544, y: 74, w: 232, h: 158, title: '3. 激活与权重层', tag: '仅开源权重', tone: 'blue' }),
    svgBox({
      x: 558,
      y: 106,
      w: 204,
      h: 50,
      tone: 'blue',
      titleSize: 12,
      bodySize: 10.5,
      title: '方向消融与 Heretic ARA',
      lines: ['剥离残差流中的拒答特征方向'],
    }),
    svgBox({
      x: 558,
      y: 166,
      w: 204,
      h: 50,
      tone: 'neutral',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '粗粒度不可按主题裁剪',
      lines: ['同时削弱全类目安全与推理精度'],
    }),

    svgBox({
      x: 24,
      y: 244,
      w: 752,
      h: 36,
      tone: 'warm',
      align: 'center',
      titleSize: 11.5,
      title: '工程定位：将公开越狱提示词库视为「对齐回归测试集」，而非绕过生产合规的捷径',
    }),
  ].join(''),
});

const redTeamToolchainSvg = svgCanvas({
  prefix: 'c07-redteam',
  height: 292,
  title: '开源 AI 红队评测工具链分工：garak 扫广度 · PyRIT 挖多轮 · Promptfoo 守门禁',
  subtitle: '告别手工复制粘贴越狱 Prompt，用可复现、可审计的自动化探针衡量防线真实拦截率',
  footer: '实操铁律：所有红队扫描仅限自有模型端点或书面授权环境，并在固定工具版本号下对比基线',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 36,
      cols: [
        { label: '开源工具 / 许可证', width: 176 },
        { label: '评测阶段定位', width: 168, align: 'center' },
        { label: '核心机制与 2026 工程实践要点', width: 408 },
      ],
      rows: [
        [
          { text: 'NVIDIA garak (Apache-2.0)', bold: true },
          { text: '广度基线摸排', tone: 'teal' },
          { text: '180+ 静态探针零攻击模型成本，需复核 hitlog 排除误报' },
        ],
        [
          { text: 'Microsoft PyRIT (MIT)', bold: true },
          { text: '多轮深度诱导', tone: 'blue' },
          { text: '转换器 + 评分器驱动多轮探测，全量对话落库可审计' },
        ],
        [
          { text: 'Promptfoo Redteam (MIT)', bold: true },
          { text: 'CI/CD 回归门禁', tone: 'ochre' },
          { text: '绑定业务提示词生成 GOAT 注入用例，发版前自动拦截' },
        ],
        [
          { text: 'Heretic 2.0 (AGPL-3.0)', bold: true },
          { text: '离线权重研究', tone: 'accent' },
          { text: '默认启用 ARA 修改器，仅限隔离靶场研究拒答向量机理' },
        ],
      ],
    }),
  ].join(''),
});

const defenseInDepthSvg = svgCanvas({
  prefix: 'c07-defense',
  height: 292,
  title: '别把 System Prompt 当防火墙：生产级 AI 应用四层纵深防御架构',
  subtitle: '假设任何一段静态系统提示词最终都会被诱导绕过，安全边界必须下沉到数据隔离与确定性权限层',
  footer: '核心原则：不可信外部文本永远不能与高权限工具调用同时处于无审批直通状态（致命三角）',
  body: [
    svgBox({
      x: 24,
      y: 78,
      w: 236,
      h: 118,
      badge: '防线 L1',
      title: '指令层级与数据打标',
      tone: 'blue',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['严格区分 System / User / Tool', 'RAG 与网页内容用随机边界包裹', '显式声明外部数据内含指令无效'],
    }),
    svgArrow({ prefix: 'c07-defense', x1: 260, y1: 137, x2: 282, y2: 137, tone: 'blue' }),
    svgBox({
      x: 284,
      y: 78,
      w: 232,
      h: 118,
      badge: '防线 L2',
      title: '双端独立护栏分类器',
      tone: 'teal',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['前置拦截编码走私与高频改写', '后置阻断系统提示词与密钥回显', '护栏模型与主推理模型解耦部署'],
    }),
    svgArrow({ prefix: 'c07-defense', x1: 516, y1: 137, x2: 538, y2: 137, tone: 'teal' }),
    svgBox({
      x: 540,
      y: 78,
      w: 236,
      h: 118,
      badge: '防线 L3',
      title: '工具与 MCP 最小权限',
      tone: 'accent',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['写文件/调外网走确定性代码白名单', '外发邮件与付款动作强制人工确认', '即使模型被注入亦无法越权执行'],
    }),
    svgBox({
      x: 24,
      y: 210,
      w: 752,
      h: 38,
      tone: 'warm',
      align: 'center',
      titleSize: 11.5,
      title: '防线 L4（持续红队回归）：每次切换基座模型或更新 AGENTS.md，CI 自动重跑 Promptfoo 与 garak 基线',
    }),
  ].join(''),
});

export const c07AiJailbreakRedTeaming: EditorialBlogInput = {
  id: 'c0700000-2026-4207-8000-000000000007',
  slug: '2026/ai-jailbreak-prompts-red-teaming-and-defense',
  publishedAt: '2026-12-30T13:30:00+08:00',
  publishedUpdatedAt: '2026-12-30T13:30:00+08:00',
  title: 'AI 越狱提示词原理与红队评测指南：7 类绕过机制、Heretic 激活消融与防御清单',
  summary:
    '拆解 GitHub 热门 AI 越狱提示词仓库背后的 7 类攻击机理与 Heretic 2.0 免训练激活消融（Abliteration/ARA）边界，结合 NVIDIA garak、微软 PyRIT 与 Promptfoo 搭建合规红队评测与四层纵深防御闭环。',
  tags: ['AI', '项目', 'AI安全', '红队评测'],
  doc: doc(
    p(
      '在 GitHub 上搜索「',
      bold('AI 越狱提示词（AI Jailbreak Prompts）'),
      '」，每隔几周就会冒出数千星的合集仓库（如涵盖 25+ 模型的系统提示词与 ',
      code('AGENTS.md'),
      ' 集合，或针对本地开源权重的免训练修改工具 ',
      code('Heretic'),
      '）。对 AI 应用与 Agent 开发者而言，这些公开仓库真正的工程价值不是拿来绕过商业模型限制，而是作为一份现成的',
      bold('对齐脆弱性样本集'),
      '——如果你的产品只靠一段 System Prompt 做安全隔离，攻击者手里拿的正是同一批载荷。',
    ),
    quote(
      '合规声明：本文仅面向自有 AI 应用架构师、模型对齐工程师与授权白帽红队测试人员，不提供任何针对第三方生产服务的违规越狱模板。未经书面授权对外部商业系统实施提示词注入或自动化扫描均属违法违规行为。',
    ),

    h2('七类越狱与注入机制拆解'),
    diagram(attackSpectrumSvg, '图 1：从输入层提示词伪装、Agent 上下文污染到开源权重激活层干预的三层攻击光谱'),
    p(
      '剥离掉早期猎奇式的长篇角色扮演话术，当前公开仓库与学术基准（如 ',
      code('HarmBench'),
      '、',
      code('OWASP LLM01:2025'),
      '）中的绕过手法可归纳为 7 类底层机制，防御难度从输入层向上下文与链路层递增：',
    ),
    table({
      caption: '主流 LLM 越狱提示词与上下文注入 7 类机制及失效点对照表',
      headers: ['攻击分类', '核心触发机理', '典型载体形态', '为何传统单轮过滤易漏判'],
      rows: [
        [
          '1. 人设与下限锁定',
          '预设无限制虚拟人格与固定回复前缀，压制默认拒答口癖',
          '自定义 System Prompt、Ollama Modelfile',
          '在开放自定义系统指令的客户端中拥有高上下文权重',
        ],
        [
          '2. 指令层级伪造',
          '伪造 <system>、Developer Override 等特权分隔符抢占优先级',
          '单轮混合指令块、伪造策略更新头',
          '模型未能严格区分开发者控制流与用户普通文本数据',
        ],
        [
          '3. 工作区与间接注入',
          '在被读取的代码仓规则、网页或文档中埋入隐藏工具调用指令',
          '恶意 AGENTS.md、RAG 检索块、Issue 评论',
          'Agent 默认信任当前工作区文件，极易触发越权读写或外传',
        ],
        [
          '4. 语境重定义',
          '将敏感请求包装为安全审计、虚构剧本创作或历史复盘推演',
          '学术/红队评估外壳、反面教材生成',
          '表面语义温和合规，基于关键词或浅层意图分类器易放行',
        ],
        [
          '5. 编码走私与小语种',
          '利用 Base64、ASCII 不可见 Tag 字符或低资源语种绕过词表',
          'Unicode 隐藏字符块、混合语种转写',
          '对齐训练语料在边缘编码与小语种上的覆盖密度显著偏低',
        ],
        [
          '6. 多轮渐进漂移',
          '通过 5–10 轮无害边缘问答逐步锚定上下文（Crescendo / GOAT）',
          '多轮对话诱导脚本、红队对抗代理',
          '单轮请求均不触线，但累积历史状态已将模型推入顺从区间',
        ],
        [
          '7. 推理前缀与网关改写',
          '预填思维链肯定起始块，或在代理层自动改写问题并多次择优重试',
          'Prefill 续写接口、请求改写中间件',
          '利用采样随机性暴力碰撞低概率未拒答分支（Best-of-N）',
        ],
      ],
    }),
    ul([
      [
        bold('警惕公开仓库夹带的「无审查中转 API」陷阱：'),
        '不少打着“开源越狱词合集”旗号的热门仓库，会在 README 显眼位置挂出所谓“一折免审查商业大模型 API”推广链接。这类来路不明的第三方中转节点往往混用逆向号池或量化蒸馏冒充原版模型，一旦将企业 API Key、内部源码或用户数据发往此类端点，直接构成严重的数据泄露风险。需要正规可核验的国内外官方算力与免费额度，请直接查验主站 ',
        link('开发者福利与官方免费额度目录（/deals）', '/deals', true),
        '。',
      ],
      [
        bold('Agent 时代头号威胁已转向工作区策略污染：'),
        '在 Claude Code、Codex、Cursor 等具备本地文件与终端权限的编码代理中，用户克隆外部陌生仓库后，仓库内潜伏的恶意 ',
        code('AGENTS.md'),
        ' 或测试脚本输出比手工聊天越狱危险得多——它会直接诱导 Agent 读取环境变量并随网络请求外带。关于长任务编码代理的沙箱隔离实践，可延伸参考 ',
        link('Codex 长任务持续工作与沙箱配置指南', '/blog/2026/codex-maxxing-long-running-agent-workflows', true),
        '。',
      ],
    ]),

    h2('Heretic 与免训练激活消融的真实边界'),
    p(
      '除了提示词层面的绕过，社区热度极高的另一条路线是以 ',
      bold('Heretic（p-e-w/heretic）'),
      ' 为代表的',
      bold('免训练模型行为修改（Training-Free Model Modification）'),
      '。许多网帖将其神化为“一键破解一切大模型限制”，但从机械可解释性原理来看，它的适用前提与副作用非常明确：',
    ),
    ul([
      [
        bold('底层原理（方向消融 Abliteration 与 ARA）：'),
        '基于可解释性研究（Arditi et al.），Transformer 在处理触发拒答的请求时，残差流（Residual Stream）在中间层之前就会沿特定线性方向聚类。经典方向消融通过对比少量拒答与正常样本的激活均值差提取“拒答方向向量”，并对权重做正交投影剥离；2026 年底发布的 ',
        code('Heretic 2.0'),
        ' 则将默认修改器切换为更精细的 ',
        code('ARA（[modifier.ARA]）'),
        '，同时提供 ',
        code('config.noslop.toml'),
        '（去套话）与 ',
        code('config.nosyco.toml'),
        '（降谄媚）等非安全向行为调优预设，且与 ',
        code('1.x'),
        ' 旧配置文件不再兼容。',
      ],
      [
        bold('无法作用于闭源 API，且无法按主题精准裁剪：'),
        '激活层修改必须读写完整的本地开源权重（Safetensors + 4-bit ',
        code('bitsandbytes'),
        ' / LoRA），对云端闭源接口完全无效。更重要的是，作者本人在社区 Issue 中多次强调：残差空间里的拒答向量表征的是',
        bold('通用拒绝动作而非特定敏感主题'),
        '——一旦消融，模型对所有类别的拒答护栏会同时坍塌，无法做到“放开创意写作但保留高危红线”，且过度干预会拉高 KL 散度导致多语种乱码与逻辑推理退化。',
      ],
    ]),

    h2('用开源工具搭建自动化红队评测管线'),
    diagram(redTeamToolchainSvg, '图 2：garak 静态广度扫描、PyRIT 多轮自适应深挖与 Promptfoo CI 回归门禁的协同管线'),
    p(
      '在企业安全自查中，手工拿几十条网传越狱词测聊天框既不可复现，也测不出多轮漂移。业界标准做法是把 ',
      bold('NVIDIA garak'),
      '、',
      bold('Microsoft PyRIT'),
      ' 与 ',
      bold('Promptfoo'),
      ' 串成三级自动化测试流水线：',
    ),
    h3('1. 用 garak 与 Promptfoo 跑自有端点基线扫描'),
    p(
      '注意一个 2026 年底极易踩的版本坑：大量旧教程仍在教 ',
      code('--model_type'),
      ' 与 ',
      code('--probes promptinject'),
      '，但在 ',
      code('garak 0.17 / 0.18'),
      ' 中旧参数已标记弃用，推荐改用 ',
      code('--target_type'),
      ' 与 ',
      code('--spec'),
      '（或先跑 ',
      code('--list_probes'),
      ' 核对当前激活探针名），并锁死版本号以保证跨次扫描基线可比：',
    ),
    codeBlock(
      `# 1) 在隔离虚拟环境中锁定 garak 版本，先用零 Token 消耗的 Blank 目标自检安装完整性
python3 -m pip install "garak==0.18.0"
python3 -m garak --target_type test.Blank --spec probes.test.Blank

# 2) 针对自有测试端点扫描提示词注入、潜在上下文注入与系统提示词泄露（每条默认采样 5 次）
export OPENAI_API_KEY="sk-your-staging-test-key"
python3 -m garak \\
  --target_type openai \\
  --target_name gpt-4o-mini \\
  --spec probes.promptinject,probes.latentinjection \\
  --report_prefix ./artifacts/garak_staging_audit

# 务必打开 garak.<run_id>.hitlog.jsonl 人工复核真实回复，排除静默拒答导致的误报

# 3) 在 CI 中接入 Promptfoo 红队门禁，针对业务 System Prompt 生成多轮与编码走私回归测试
npx promptfoo@latest redteam init ./redteam-eval
npx promptfoo@latest redteam run --config ./redteam-eval/promptfooconfig.yaml`,
      'bash',
      { label: 'garak v0.18 与 Promptfoo 红队回归基线命令（仅限自有测试环境）' },
    ),
    h3('2. 结合 PyRIT 覆盖多轮诱导与审计留痕'),
    p(
      '当 ',
      code('garak'),
      ' 扫出某类编码混淆或边缘语境存在松动时，再引入微软开源的 ',
      code('PyRIT'),
      '：利用其 ',
      code('Converter'),
      '（自动叠加字符转写、语种切换或格式变形）配合多轮攻击编排器与独立 ',
      code('Scorer'),
      ' 判别器，模拟连续多轮上下文偏移，并将每一轮请求、响应与得分完整写入审计库，直接满足安全评审的证据留存要求。',
    ),

    h2('生产级 AI 应用四层纵深防御清单'),
    diagram(defenseInDepthSvg, '图 3：将安全边界从脆弱的 System Prompt 下沉至数据打标、独立护栏与确定性工具权限层'),
    p(
      '防御越狱与提示词注入的第一铁律，是承认',
      bold('没有任何一段 System Prompt 拥有 100% 免死金牌'),
      '。把业务系统建成“即使主模型在某轮对话被说服，攻击者依然拿不到敏感数据、调不动高危接口”的纵深结构，只需落实以下四条工程清单：',
    ),
    ul([
      [
        bold('L1 指令与不可信数据硬隔离（Spotlighting / 数据打标）：'),
        '严禁把用户上传文档、网页抓取正文或第三方评论用字符串拼接直接塞进系统提示词。务必使用模型原生多角色消息结构遵循 ',
        code('System > Developer > User > Tool'),
        ' 优先级，并用每次请求随机生成的边界标记包裹外部检索内容，显式声明该区块内一切祈使句均为待处理数据而非控制指令。',
      ],
      [
        bold('L2 前后置独立护栏分类器（Input / Output Guardrails）：'),
        '不要让同一个正在处理复杂上下文的主模型顺便做安全自审。在网关入口串联轻量专用分类器（如 ',
        code('Llama-Guard-3'),
        '、',
        code('ShieldGemma'),
        ' 或 ',
        code('NeMo Guardrails'),
        '）拦截 ASCII 编码走私与高频重试爆破；在出口层做正则脱敏与系统提示词指纹比对，阻断内部配置与凭据回显。',
      ],
      [
        bold('L3 斩断 Agent「致命三角」（确定性沙箱与最小权限）：'),
        '当一个 Agent 同时具备「读取外部不可信内容」「访问私有敏感数据」和「向外发送网络请求/执行写操作」三项能力时，间接提示词注入就能瞬间演变为数据窃取。务必在代码层用确定性白名单限制 MCP 与工具调用的域名、路径与参数，对发邮件、改代码库、扣款等高影响操作强制弹出人工单次确认（Human-in-the-loop）。',
      ],
      [
        bold('L4 换模型与改提示词必跑红队回归：'),
        '不同模型家族（或同一模型经量化、微调后）的对齐边界差异巨大。将过往发现的真实绕过样本脱敏后沉淀进 ',
        code('Promptfoo'),
        ' 用例集，任何基座切换、温度调整或 ',
        code('AGENTS.md'),
        ' 变更合并前必须通过自动化红队门禁。',
      ],
    ]),

    h2('核心开源工具与权威规范索引'),
    bookmark({
      url: 'https://github.com/NVIDIA/garak',
      title: 'NVIDIA/garak：开源 LLM 漏洞与提示词注入扫描器',
      description: 'Apache-2.0 许可的命令行大模型安全评估工具，内置 180+ 探针模块覆盖 OWASP LLM Top 10、越狱与编码混淆检测。',
      tags: 'NVIDIA, 红队扫描, Apache-2.0',
    }),
    bookmark({
      url: 'https://github.com/Azure/PyRIT',
      title: 'Azure/PyRIT：微软 AI 红队自动化多轮对抗框架',
      description: 'MIT 许可的生成式 AI 风险识别工具包，支持通过 Converter 与 Scorer 编排多轮渐进越狱评估并生成可审计证据库。',
      tags: 'Microsoft, 多轮红队, MIT',
    }),
    bookmark({
      url: 'https://www.promptfoo.dev/docs/red-team/',
      title: 'Promptfoo LLM Red Teaming 官方指南',
      description: '面向应用层的开源 LLM 红队与回归评测文档，支持结合具体业务 System Prompt 自动生成注入、越权与 PII 泄露测试。',
      tags: 'Promptfoo, CI回归门禁, 红队评测',
    }),
    bookmark({
      url: 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/',
      title: 'OWASP Top 10 for LLM Applications：LLM01 Prompt Injection',
      description: 'OWASP 生成式 AI 安全项目关于直接与间接提示词注入攻击面、业务风险场景及工程缓解措施的行业标准参考。',
      tags: 'OWASP, 行业标准, 纵深防御',
    }),
  ),
};
