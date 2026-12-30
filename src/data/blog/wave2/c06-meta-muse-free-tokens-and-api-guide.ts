import {
  bold,
  bookmark,
  code,
  codeBlock,
  diagram,
  doc,
  h2,
  link,
  p,
  quote,
  table,
  ul,
} from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const museClaimSvg = svgCanvas({
  prefix: 'c06-claim',
  height: 312,
  title: '一图看清：10 亿官方邀请 vs 30 亿 TG 机器人真相',
  subtitle: 'Muse Token 仅限 muse.ai 个人代理沙箱内消耗，不可导出为 API Key，也不通用开发者接口',
  footer: '避坑底线：切勿向任何第三方 Bot 发送手机号验证码或登录态；注册满 48 小时后兑换入口自动隐藏',
  body: [
    svgPanel({ x: 24, y: 74, w: 232, h: 156, title: '1. 官方免费基准', tag: '自动刷新', tone: 'teal' }),
    svgBox({
      x: 38,
      y: 106,
      w: 204,
      h: 50,
      tone: 'neutral',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '每周约 1 亿基础额度',
      lines: ['Free 档按周重置 · 免绑卡'],
    }),
    svgBox({
      x: 38,
      y: 166,
      w: 204,
      h: 50,
      tone: 'teal',
      titleSize: 12,
      bodySize: 10.5,
      title: '48h 内填码双向送 10 亿',
      lines: ['Settings 内兑换 · 实时到账'],
    }),

    svgArrow({ prefix: 'c06-claim', x1: 256, y1: 152, x2: 284, y2: 152, tone: 'teal' }),

    svgPanel({ x: 286, y: 74, w: 228, h: 156, title: '2. TG 机器人原理', tag: '机刷裂变', tone: 'ochre' }),
    svgBox({
      x: 300,
      y: 106,
      w: 200,
      h: 50,
      tone: 'ochre',
      titleSize: 12,
      bodySize: 10.5,
      title: '自动池刷 3 次受邀',
      lines: ['3 × 10 亿 = 所谓 30 亿额度'],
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
      title: '单号官方上限 20 人',
      lines: ['合计最高 200 亿邀请奖励'],
    }),

    svgArrow({ prefix: 'c06-claim', x1: 514, y1: 152, x2: 542, y2: 152, tone: 'ochre' }),

    svgPanel({ x: 544, y: 74, w: 232, h: 156, title: '3. 真实风控代价', tag: '高危预警', tone: 'accent' }),
    svgBox({
      x: 558,
      y: 106,
      w: 204,
      h: 50,
      tone: 'accent',
      titleSize: 12,
      bodySize: 10.5,
      title: '批量假号连坐回收',
      lines: ['机刷关联易触发 Meta 封号'],
    }),
    svgBox({
      x: 558,
      y: 166,
      w: 204,
      h: 50,
      tone: 'warm',
      stripe: true,
      titleSize: 12,
      bodySize: 10.5,
      title: '云端 VM 静默高消耗',
      lines: ['规划+网页截图全计入池'],
    }),

    svgBox({
      x: 24,
      y: 242,
      w: 752,
      h: 34,
      tone: 'warm',
      align: 'center',
      titleSize: 11.5,
      title: '实测换算：10 亿 Muse Token ≈ 免费档 10 周用量（按 Power 订阅折算约 $9），仅建议熟人真实互填',
    }),
  ].join(''),
});

const museTracksSvg = svgCanvas({
  prefix: 'c06-tracks',
  height: 316,
  title: '别搞混两条轨道：Muse 个人代理 vs Meta 开发者模型',
  subtitle: '消费端按周包计量云端 VM 动作；写代码调接口或本地私有部署需走 Meta Model API 与开源权重',
  footer: '选型建议：自建 Agent 管线可用 Ember 1.1 跑低成本子代理，或用 16GB 显卡本地跑 Glimmer 30B',
  body: [
    svgTable({
      x: 24,
      y: 74,
      headerH: 28,
      rowH: 34,
      cols: [
        { label: '产品 / 模型层级', width: 176 },
        { label: '计费与免费额度', width: 184, align: 'center' },
        { label: '技术定位与调用方式', width: 392 },
      ],
      rows: [
        [
          { text: 'Muse 个人代理 Free', bold: true },
          { text: '约 100M/周 + 邀请 1B', tone: 'teal' },
          { text: 'muse.ai 独立云端 VM + 浏览器操作，无 API Key' },
        ],
        [
          { text: 'Muse Power / Max', bold: true },
          { text: '$20 / $100 月付周包', tone: 'blue' },
          { text: '500M 或 3B/周不结转，含每日 10–20 通语音外呼' },
        ],
        [
          { text: 'Muse Wonder / Spark', bold: true },
          { text: '$4/$20 · $1.25/$4.25', tone: 'ochre', mono: true },
          { text: 'dev.meta.ai 1M 上下文 API，长程编码与主循环' },
        ],
        [
          { text: 'Muse Ember 1.1', bold: true },
          { text: '$0.07 / $0.35 每百万', tone: 'teal', mono: true },
          { text: '高性价比多模态 API，适合子代理、路由与批处理' },
        ],
        [
          { text: 'Muse Glimmer 1.5', bold: true },
          { text: 'Apache 2.0 开源免费', tone: 'accent' },
          { text: '30B 蒸馏权重，单张 16GB 显卡即可本地离线部署' },
        ],
      ],
    }),
  ].join(''),
});

const museGatesSvg = svgCanvas({
  prefix: 'c06-gates',
  height: 288,
  title: '地区未开放与账号安全：三道准入校验与隔离清单',
  subtitle: '2026 年 12 月已开放美、欧、英、日、新、韩、港澳台等 45 个地区，风控校验位于账号层而非单纯 IP',
  footer: '企业安全红线：Muse 暂无企业 SSO 与审计日志导出，切勿授权公司邮箱、内部日历与企业信用卡',
  body: [
    svgBox({
      x: 24,
      y: 78,
      w: 236,
      h: 118,
      badge: '校验 01',
      title: 'Meta 账号与商店区',
      tone: 'blue',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['已覆盖港澳台/新日韩/欧美', '校验 Meta 账号归属与 18+', '单纯切换代理 IP 无法绕过'],
    }),
    svgArrow({ prefix: 'c06-gates', x1: 260, y1: 137, x2: 282, y2: 137, tone: 'blue' }),
    svgBox({
      x: 284,
      y: 78,
      w: 232,
      h: 118,
      badge: '校验 02',
      title: '主力老号勿碰黑产跳板',
      tone: 'ochre',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['新开放区已免除强制绑卡', '强改老号归属易锁社交号', '未开放区建议直接调 API'],
    }),
    svgArrow({ prefix: 'c06-gates', x1: 516, y1: 137, x2: 538, y2: 137, tone: 'ochre' }),
    svgBox({
      x: 540,
      y: 78,
      w: 236,
      h: 118,
      badge: '校验 03',
      title: 'Secure VM 授权边界',
      tone: 'accent',
      titleSize: 12.5,
      bodySize: 10.5,
      lines: ['Sentinel 拦截敏感外发动作', '优先选单次授权而非永久', '设置内关闭对话训练共享'],
    }),
    svgBox({
      x: 24,
      y: 210,
      w: 752,
      h: 38,
      tone: 'warm',
      align: 'center',
      titleSize: 11.5,
      title: '兑换路径：注册 48 小时内打开 Settings → General → Redeem Invite Code，确认余额实时到账',
    }),
  ].join(''),
});

export const c06MetaMuseFreeTokens: EditorialBlogInput = {
  id: 'c0600000-2026-4206-8000-000000000006',
  slug: '2026/meta-muse-free-tokens-and-api-guide',
  publishedAt: '2026-12-30T11:00:00+08:00',
  publishedUpdatedAt: '2026-12-30T11:00:00+08:00',
  title: 'Meta Muse 免费额度指南',
  summary:
    '三张图理清 Meta 个人 AI 代理 Muse（muse.ai）的 10 亿官方邀请与「30 亿 Telegram 机器人」真相：云端 VM 计费口径、45 个开放地区账号校验、风控避坑，以及与 Meta Model API / Glimmer 30B 开源权重的边界。',
  tags: ['AI', 'Meta Muse', 'Agent工程', '免费额度'],
  doc: doc(
    p(
      '不少开发者搜索「',
      bold('Muse AI 30 亿免费 Token'),
      '」或「',
      bold('Muse 邀请码 Telegram 机器人'),
      '」，源头是 Meta 推出的个人 AI 代理 ',
      bold('Meta Muse（muse.ai）'),
      ' 上线后的裂变邀请奖励（注：早期部分快讯曾将其误传为同名旧视频托管工具，它实际由 Meta Superintelligence Labs 的 ',
      code('Muse Spark'),
      ' 系列大模型驱动）。动手领额度前，先把它的真实计量口径和风控边界算清楚。',
    ),
    h2('免费额度与机器人的真相'),
    diagram(museClaimSvg, '图 1：Meta Muse 官方 10 亿双向邀请机制 vs 第三方 Telegram 互助机器人的机刷原理与风险'),
    quote(
      '核心事实：Muse Token 是 muse.ai 云端沙箱（Muse Secure VM）的内部行动点数——Agent 在后台做任务规划、打开浏览器抓网页、截取屏幕都会静默扣减，不能导出成 API Key 给 Cursor 或 Claude Code 调用。',
    ),
    ul([
      [
        bold('官方原生规则（双向各 10 亿）：'),
        '免费档默认自带每周刷新的基础额度（发布基准约 1 亿/周，足以覆盖日常邮件、日程与普通问答）。新账号在注册后 ',
        bold('48 小时硬窗口内'),
        ' 进入 ',
        code('Settings → General → Redeem Invite Code'),
        ' 填入邀请码，双方各得 ',
        bold('10 亿（1B）一次性奖励 Token'),
        '，单号最多邀请 20 人（上限 200 亿）。超过 48 小时未填，兑换入口直接消失。',
      ],
      [
        bold('所谓「30 亿 TG 机器人」在做什么：'),
        '社区流传的 ',
        code('satudigitalbot'),
        ' 等机器人并非官方发放的特殊兑换码，而是把你提交的 6 位邀请码塞进自动化新号池，替你批量刷满 3 次受邀激活（',
        code('3 × 10 亿 = 30 亿'),
        '）。这类黑盒机刷随时可能触发 Meta 反作弊回收甚至连坐封禁主账号；即便互填邀请码，也优先找真实熟人，且绝不向任何 Bot 提供手机号、验证码或登录 Cookie。',
      ],
    ]),
    h2('应用额度与 API 彻底隔离'),
    diagram(museTracksSvg, '图 2：消费端 Muse 个人代理周包与开发者 Meta Model API / 开源权重的双轨对比'),
    p(
      '为什么 Meta 敢在消费端一次送「10 亿 Token」？按官方订阅档折算，',
      code('$20/月'),
      ' 的 Power 档每周给 5 亿（月均约 22 亿），10 亿 Muse Token 的实际账面价值约 ',
      bold('$8–$9'),
      '。如果你真正需要的是在代码或自建 Agent 里调接口，应当直接走 ',
      code('dev.meta.ai'),
      ' 或本地开源权重，而不是去折腾消费端邀请码：',
    ),
    table({
      caption: 'Meta Muse 生态四大入口与开发者替代路径核对表（2026 年 12 月）',
      headers: ['入口 / 模型', '开放方式', '定价 / 免费政策', '适用人群与限制'],
      rows: [
        [
          'Muse App / muse.ai',
          '个人 Meta 账号（18+）',
          'Free 周刷新；邀请码一次性 +1B；Power $20/月',
          '日常邮件、日程、网页代办；无 API Key，闲置周额度不结转',
        ],
        [
          'muse-spark-1.3 / wonder-1.0',
          'Meta Model API / OpenRouter',
          'Spark $1.25/$4.25；Wonder $4/$20（每百万）',
          '1M 上下文无长文本附加费，兼容 OpenAI 与 Anthropic 接口格式',
        ],
        [
          'muse-ember-1.1',
          'Meta Model API / OpenRouter',
          '$0.07 输入 / $0.35 输出（每百万，缓存 $0.002）',
          '支持图文音视频输入，适合高并发子代理、工具路由与分类批处理',
        ],
        [
          'Muse Glimmer 1.5 (30B)',
          'Hugging Face 开源权重',
          'Apache 2.0 免费商用，零云端账单',
          '从 Muse Spark 蒸馏，128K 上下文，单张 16GB 显卡可本地流畅运行',
        ],
      ],
    }),
    h2('地区限制与 48 小时避坑'),
    diagram(museGatesSvg, '图 3：解决「Muse 尚未在你的国家或地区开放」的排查顺序与云端 VM 权限隔离建议'),
    p(
      '遇到「',
      bold('Muse 尚未在你的国家或地区开放 / 并非对所有受众开放'),
      '」时，先不要盲目照搬早期帖子里“借远程云浏览器跳板 + 强绑卡”的野路子。截至 2026 年 12 月中下旬，Meta 已将 Muse 扩展至 ',
      bold('45 个国家与地区'),
      '（除美、加、英、欧盟 27 国、澳、印外，亚太区已正式覆盖 ',
      bold('中国香港、中国台湾、新加坡、日本、韩国'),
      '），且新开放市场已取消早期美区注册强制绑卡门槛。',
    ),
    ul([
      [
        bold('账号层校验而非纯 IP 拦截：'),
        '前端介绍页全球可读，真正拦截发生在登录时对 ',
        bold('Meta 账号所属地区、App Store 商店区（App ID 6760173601）及 18+ 年龄信息'),
        ' 的核验。不要拿绑着重要社交关系的老账号强刷非属地跳板，以免触发 Meta Accounts Center 风控锁号。',
      ],
      [
        bold('云端沙箱权限最小化：'),
        'Muse 每个用户独占一台 Linux 云端虚拟机，由独立的 ',
        code('Sentinel'),
        ' 进程审批外部网络和发信/付款动作。但因缺乏企业管理后台与日志导出，个人尝鲜时务必关闭「允许用于模型训练」，并对写操作一律选「单次确认（One-time）」而非永久放行。',
      ],
    ]),
    h2('开发者 API 与本地跑法'),
    p(
      '如果你的目标是把 Muse 模型接入自己的编码工具或 Agent 工作流，下面两条正规工程路径远比刷消费端邀请码稳定。本地 Windows / Linux NVIDIA 独显用户可直接搭配 ',
      link('FLYX 零依赖推理引擎', '/blog/2026/flyx-zero-dependency-local-llm-engine', true),
      ' 跑 Apache 2.0 开源的 ',
      code('Muse-Glimmer-1.5-30B'),
      '；需要更多国内直连的免费大模型 API 额度，也可直接查阅主站实时核验的 ',
      link('开发者福利与免费额度目录（/deals）', '/deals', true),
      '：',
    ),
    codeBlock(
      `# 方案 A：通过 Meta Model API（OpenAI 兼容端点）用 Ember 1.1 跑超低成本子代理
curl https://api.meta.ai/v1/chat/completions \\
  -H "Authorization: Bearer $META_MODEL_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "muse-ember-1.1",
    "messages": [{"role": "user", "content": "提取以下日志中的失败任务并返回 JSON"}]
  }'

# 方案 B：单张 16GB 显卡本地零成本运行开源 Muse Glimmer 1.5 30B（Apache 2.0）
# 兼容 llama.cpp / Ollama / vLLM / FLYX，暴露本地 OpenAI 兼容接口
./bin/flyx serve unsloth/Muse-Glimmer-1.5-30B-GGUF:UD-IQ2_M --ctx 32768 --auto`,
      'bash',
      { label: 'Meta Model API 与 Glimmer 30B 本地部署示例' },
    ),
    h2('官方入口与参考文档'),
    bookmark({
      url: 'https://muse.ai/',
      title: 'Meta Muse 官方入口（muse.ai）',
      description: 'Meta 个人 AI 代理 Web 端与 iOS / Android 应用下载入口，登录后可在 Settings 查看周额度与兑换邀请码。',
      tags: 'Meta Muse, 个人Agent, 官方入口',
    }),
    bookmark({
      url: 'https://www.meta.com/help/subscriptions/1021145227643680/',
      title: 'Meta Help Center：About Muse subscriptions',
      description: 'Meta 官方帮助中心对 Muse 免费周刷新额度、Power（$20/月）与 Maximum（$100/月）订阅规则的权威说明。',
      tags: 'Meta官方文档, 计费规则',
    }),
    bookmark({
      url: 'https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/',
      title: 'Meta Newsroom：Introducing Muse',
      description: 'Meta 官方发布公告，详述 Muse Secure VM 独立云端沙箱、Sentinel 权限网关与 Link 一次性虚拟卡安全架构。',
      tags: 'Meta Newsroom, 安全架构',
    }),
  ),
};
