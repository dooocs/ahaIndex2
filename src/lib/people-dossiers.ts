// 人物深度档案（PersonDossier）：先展示代表作品与真实账本（营收/成本/利润或硬成果），
// 再拆解全网交叉核验后的精准评价、起点约束、关键路径、踩坑代价与工具系统。

import type { PracticeGroup } from './people.ts';

export const DOSSIER_CATEGORIES = [
  '独立创造 / 创业',
  '专业深耕 / 内容复利',
  '转型与破局',
  '身体与精力重塑',
  '校园起步',
] as const;

export type DossierCategory = (typeof DOSSIER_CATEGORIES)[number];
export type DossierStage = '0→1 已跑通' | '中阶标杆' | '进行中';
export type WorkStatus = '主力在跑' | '已退出' | '已开源交接' | '已关停' | '持续迭代' | '成果凭证';

export interface DossierWork {
  name: string;
  tagline: string;
  status: WorkStatus;
  metric: string;
  url?: string;
  note?: string;
}

export interface LedgerItem {
  label: string;
  value: string;
  detail?: string;
  tone?: 'accent' | 'neutral';
}

export interface DossierStep {
  phase: string;
  title: string;
  body: string;
}

export interface PersonDossier {
  slug: string;
  name: string;
  alias?: string;
  role: string;
  category: DossierCategory;
  /** Maps to an existing /people filter tab until full taxonomy migration. */
  filterGroup: PracticeGroup;
  stage: DossierStage;
  originTags: string[];
  headline: string;
  /** Compact works preview & 3 hard ledger facts for /people directory cards. */
  cardWorks: string;
  cardSummary: string;
  cardFacts: readonly [readonly [string, string], readonly [string, string], readonly [string, string]];
  avatarUrl?: string;
  profiles: { label: string; url: string }[];
  works: DossierWork[];
  ledger: {
    title: string;
    asOf: string;
    items: LedgerItem[];
    caveat: string;
  };
  verdict: {
    summary: string;
    correction?: string;
  };
  steps: DossierStep[];
  pitfalls: { title: string; body: string }[];
  toolkit: { label: string; value: string }[];
  tryThis: string;
  sources: { title: string; url: string; platform: string; date?: string }[];
  verifiedAt: string;
}

export const PERSON_DOSSIERS: readonly PersonDossier[] = [
  {
    slug: 'bhanu-teja-pachipulusu',
    name: 'Bhanu Teja Pachipulusu',
    alias: '@pbteja1998',
    role: '印度一人独立开发者，SiteGPT 创始人、Feather 原作者',
    category: '独立创造 / 创业',
    filterGroup: '独立开发',
    stage: '中阶标杆',
    originTags: ['一人公司', '零融资', '低生活成本起步', '全网核验'],
    headline: '从失控的云账单里重写 Feather 卖出 25 万美元，再把 SiteGPT 做到月营收 2 万美元以上',
    cardWorks: 'SiteGPT · Feather（$250K 退出）',
    cardSummary: '一人零雇员零投流：从云账单暴雷中重写 Feather 现金退出，主力 SiteGPT 扛过 50% 流失后靠免费 SEO 工具稳步增长。',
    cardFacts: [
      ['主力营收', '$15.8K–$20K+/月'],
      ['估算月净利', '~$11K–$16K+'],
      ['历史退出', '$250,000'],
    ],
    profiles: [
      { label: '个人博客', url: 'https://bhanuteja.dev' },
      { label: 'GitHub', url: 'https://github.com/pbteja1998' },
      { label: 'SiteGPT', url: 'https://sitegpt.ai' },
    ],
    works: [
      {
        name: 'SiteGPT',
        tagline: '基于企业官网与帮助文档训练专属 AI 客服机器人，支持 95+ 语言与 7 天试用。',
        status: '主力在跑',
        metric: '$15.8K → $20K+ MRR · 累计营收超 $50 万',
        url: 'https://sitegpt.ai',
        note: '月付 $59 起 / 年付 $39/月起，G2 评分 4.9/5，单人运营',
      },
      {
        name: 'Feather',
        tagline: '把 Notion 页面一键发布成高速、SEO 友好的独立博客系统，服务 2,500+ 创作者与团队。',
        status: '已退出',
        metric: '峰值 ~$6K MRR · $250,000 现金出售',
        url: 'https://feather.so',
        note: '2024.06 出售给独立开发者 Tibo Louis-Lucas，腾出全部精力主攻 SiteGPT',
      },
      {
        name: 'MDX.one / useNotionCMS',
        tagline: 'Feather 的早期前作与 Notion API 实验项目。',
        status: '已关停',
        metric: '因 Vercel 账单失控被迫重构',
        note: '正是这次昂贵的架构教训，逼出了后来能卖出 25 万美元的 Feather',
      },
    ],
    ledger: {
      title: '真实账本 · 营收 / 成本 / 利润与退出',
      asOf: '综合 2023–2026 公开访谈、定价页与 GitHub 交叉核验',
      items: [
        {
          label: '主力经常性营收',
          value: '$15.8K–$20K+ / 月',
          detail: 'SiteGPT 累计营收已破 $500K',
        },
        {
          label: '主要月度成本',
          value: '~$3K–$4K / 月',
          detail: '云与服务器 $2K–$3K + OpenAI API $1K+，0 雇员 0 投流',
        },
        {
          label: '估算月度净利',
          value: '~$11K–$16K+ / 月',
          detail: '毛利高但受重度对话 Token 用量挤压，定价守住 $59/月起步',
          tone: 'accent',
        },
        {
          label: '历史现金退出',
          value: '$250,000',
          detail: '2024.06 出售 Feather（当时 ~$6K MRR，约 3.5 倍 ARR）',
        },
      ],
      caveat: '营收、退出金额与基础云/API 成本来自本人 Mixergy、Indie Hackers、X 及公开复盘披露；净利区间为扣除公开云与 API 支出后的税前估算，不含 Stripe 手续费及个人税负，且随客户 Token 消耗波动。',
    },
    verdict: {
      summary: '全网很多人把 Bhanu 归类为“踩中 ChatGPT 风口的幸运儿”，但拉通他 2020–2026 的全部公开轨迹后会发现恰恰相反：他的真正壁垒是「算清单位成本」与「工程化获客」。先吃透一次服务器账单暴雷才造出高毛利的 Feather，再在 SiteGPT 首月 50% 暴跌流失时没有去烧广告，而是批量写出几十个免费 SEO 小工具吃下长尾自然流量——这是极少数把“写代码”直接做成营销护城河的一人公司范本。',
      correction: '本站旧档案仅依据 2022 年单篇 Indie Hackers 帖子（当时 Feather 仅 $2,090 MRR），漏掉了 2024.06 以 $250,000 出售 Feather、SiteGPT 经历 50% 流失后反攻至 $20K+ MRR，以及 2025–2026 他在 Cloudflare Agents 与 AI 自动化营销上的最新迭代。',
    },
    steps: [
      {
        phase: '01 起点与约束',
        title: '工作 8 个月辞职搬回父母家，先把个人烧钱降到接近零',
        body: 'Bhanu 出身印度普通软件工程师，仅工作 8 个月就决定做独立开发。他没有靠高薪硬扛大城市房租，而是直接搬回父母家把个人固定开支压缩到极低，用“极长现金跑道”换取连续试错的心理空间。',
      },
      {
        phase: '02 第一次碰壁与重建',
        title: 'MDX.one 被云账单打穿后重写架构，2 年做到 $6K MRR 并退出',
        body: '早期做 Notion 转博客工具 MDX.one 时，随着客户访问量增长，Vercel 无服务器函数与带宽账单飙升到每月数千美元，一度不得不求助平台并暂停服务。他彻底重构缓存与底层架构更名为 Feather，靠口碑和创作者自带的页脚外链涨到约 $6K MRR，并在 2024 年 6 月以 25 万美元现金出售。',
      },
      {
        phase: '03 周末副产品引爆',
        title: '从 Feather 顺手拆出 AI 客服功能，首月借 1 万粉丝冲上 $10K MRR',
        body: '2023 年 3 月，他原本只想给 Feather 博客加个“和文章对话”的小功能，顺手利用一个周末独立做成 SiteGPT。依托此前两年公开建造（Build in Public）攒下的约 1 万名 X 粉丝，叠加 Hacker News 首页与 Product Hunt 日榜第一，上线首月冲至 $10,000 MRR。',
      },
      {
        phase: '04 扛过流失与工程化增长',
        title: '用几十个免费 SEO 小工具替代投流，把产品拉回长期复利',
        body: '首月过后，约 50% 的尝鲜客户迅速退订，月营收腰斩至约 $5K。他没有降价内卷或烧钱买量，而是筛出真正有客服刚需的 B 端企业，把起步价定在 $59/月，同时围绕“AI 客服/文档问答”持续上线几十个免费实用小工具收割自然搜索流量，2025 年底回升至 $15.8K MRR，2026 年进一步突破 $20K MRR。',
      },
    ],
    pitfalls: [
      {
        title: '高访问量直接打穿 Serverless 利润',
        body: 'MDX.one 时期没有提前测算“每次页面访问触发的函数与带宽成本”，用户越成功、作者越亏钱。对于按量计费的云服务和 LLM API，必须先按 100 倍用量算单客边际成本。',
      },
      {
        title: 'AI 产品首月爆发后的 50% 退订潮',
        body: '靠社交平台首发热度进来的大量是“好奇体验的同行”，次月就会退订。真正能留存的是愿意为“省下客服工时”买单的中小企业，首月数据绝不能直接线性外推。',
      },
      {
        title: 'LLM API 成本会吃掉低价套餐的利润',
        body: '即便一人零雇员，SiteGPT 的云与 OpenAI API 支出仍占去每月数千美元。如果定价过低（如 $9/月）且不限重度调用，重度用户会直接把单客利润打成负数。',
      },
    ],
    toolkit: [
      { label: '核心技术栈', value: 'Next.js · Vercel · Cloudflare Workers/Agents · OpenAI API · Stripe' },
      { label: '增长主杠杆', value: 'Engineering as Marketing（免费 SEO 工具矩阵）+ X 公开建造' },
      { label: '定价策略', value: '放弃低价走量，7 天绑卡试用 + $59/月起筛出高留存 B 端客户' },
      { label: '2026 新动向', value: '在 GitHub（pbteja1998）持续迭代 Claude Code 营销 Skills 与 AI Agent 自动化' },
    ],
    tryThis: '给你的产品（或打算做的副业）算一笔“极限单客账”：假设一个重度付费用户把你的额度用满，云服务 + AI API + 支付抽成一共花掉多少钱？如果毛利低于 70%，在上线前就重调架构或定价。',
    sources: [
      { title: 'SiteGPT 官网与公开定价页', url: 'https://sitegpt.ai/pricing', platform: '官方产品', date: '2026.12 核验' },
      { title: 'Feather 官网（已于 2024.06 出售给 Tibo）', url: 'https://feather.so', platform: '官方产品', date: '2026.12 核验' },
      { title: 'Bhanu Teja 个人博客（bhanuteja.dev）', url: 'https://bhanuteja.dev', platform: '个人主页', date: '2026.12 核验' },
      { title: 'GitHub 主页（pbteja1998，97 个公开仓库）', url: 'https://github.com/pbteja1998', platform: 'GitHub', date: '2026.01 活跃' },
      { title: 'I reached $25k ARR ($2,090 MRR) in 8 months. AMA', url: 'https://www.indiehackers.com/post/i-reached-25k-arr-2-090-mrr-in-8-months-ama-fd31102b4c', platform: 'Indie Hackers', date: '2022' },
    ],
    verifiedAt: '2026-12-20',
  },
  {
    slug: 'dai-canglong',
    name: '戴藏龙',
    alias: 'Lava · CanglongCl',
    role: '00 后非科班学生开发者，中央财经大学国贸本科 / USC 分析学硕士',
    category: '校园起步',
    filterGroup: '独立开发',
    stage: '0→1 已跑通',
    originTags: ['在校起步', '非计算机科班', '零后端成本', '全网核验'],
    headline: '财经专业本科生自学 Swift 不到一年，做出 50 万+ 下载开源 App 并凭复式记账工具获库克点赞',
    cardWorks: '披萨小助手 · DebitCredit',
    cardSummary: '非计算机专业大二起自学编程，零后端做出 11 国语言开源工具撬动全球用户，并结合财会专业拿下 WWDC23 优胜。',
    cardFacts: [
      ['代表作规模', '50 万+ 下载'],
      ['商业利润', '0 元（开源）'],
      ['官方背书', 'WWDC23 优胜'],
    ],
    profiles: [
      { label: '个人博客', url: 'https://i.daicanglong.top' },
      { label: 'GitHub', url: 'https://github.com/CanglongCl' },
      { label: '披萨工作室', url: 'https://pizzastudio.org' },
    ],
    works: [
      {
        name: '披萨小助手系列（原神 / 星铁）',
        tagline: '面向米哈游玩家的开源 Apple 生态原生小组件与游戏状态工具，覆盖 iOS/iPadOS/watchOS/macOS。',
        status: '已开源交接',
        metric: '全球 50 万+ 下载 · 5 万+ 日活 · App Store 4.9 分',
        url: 'https://i.daicanglong.top/projects/pizza-helper-intro',
        note: '支持 11 种语言、约 40% 海外用户；因个人开发者账号更新不便，现由披萨工作室演进为《拿铁小助手》',
      },
      {
        name: 'DebitCredit',
        tagline: '把会计学「复式记账法」平民化的 iOS 记账与教学工具，无需财会基础也能管账。',
        status: '成果凭证',
        metric: 'WWDC23 Apple Swift 学生挑战赛全球优胜奖',
        url: 'https://apps.apple.com/us/app/debitcredit/id6467542650',
        note: '获苹果 CEO Tim Cook 连线高度评价，源码开源于 GitHub（DebitCredit.swiftpm）',
      },
      {
        name: 'dsh-web-review & ropy',
        tagline: '2026 年在 GitHub 持续开源的 AI 编程 Agent 前端可视化批注插件与 Rust 跨平台剪贴板。',
        status: '持续迭代',
        metric: 'dsh-web-review 37 Stars · 2026.12 持续提交',
        url: 'https://github.com/CanglongCl',
        note: '证明其并非“拿一次奖就停更”的竞赛型学生，而是持续演进工程栈的长期创造者',
      },
    ],
    ledger: {
      title: '真实投入产出账 · 开源作品与非财务回报',
      asOf: '综合本人博客（2024）、少数派/爱范儿专访（2023）与 GitHub 提交记录（截至 2026.12）核验',
      items: [
        {
          label: '直接商业利润',
          value: '0 元（非盈利开源）',
          detail: 'AGPL-3.0 协议完全免费、无强制内购，不虚构商业收入',
        },
        {
          label: '硬核成本控制',
          value: '接近 $99 / 年',
          detail: '纯前端直连官方/第三方 API，几乎零后端服务器开支',
        },
        {
          label: '核心产出规模',
          value: '50 万+ 下载 · 5 万+ DAU',
          detail: '11 种语言、4.9/5.0 评分，B 站首条宣发视频 30 万播放',
          tone: 'accent',
        },
        {
          label: '长期职业复利',
          value: 'Apple 官方背书 + USC',
          detail: 'WWDC23 优胜奖、新华社/少数派专访，跨界拿下硬核产品履历',
        },
      ],
      caveat: '《披萨小助手》系列与《DebitCredit》均为免费开源/非盈利项目，无商业营收披露；下载量（50 万+）与日活（5 万+）取自作者 2024.01 个人博客最新项目说明（高于 2023 年媒体采访时的 30 万/3 万旧口径）。',
    },
    verdict: {
      summary: '戴藏龙给在校大学生——尤其是非计算机专业学生——打出了最值得抄的破局样本：没有后端服务器预算、没有团队，直接把「已有公开 API + Apple 原生系统特性（灵动岛、锁屏小组件）」做到比大厂官方 App《米游社》更轻快好用，从而以接近零成本撬动全球 50 万用户；再把本专业（财经/复式记账）与编程结合做出《DebitCredit》拿下 WWDC23。它证明学生时代不一定要急着赚快钱，一个真被几十万人用起来的硬作品，就是最高杠杆的长期信用资产。',
      correction: '① 不少二手报道把 WWDC23 获奖作误写成《披萨小助手》，核验本人博客与开源仓库确认为《DebitCredit》；② 早期采访流传“30 万下载”，本人最新项目文档已更新为 50 万+ 下载、5 万+ 日活、11 种语言；③ 核查 GitHub 提交记录发现，后续《拿铁小助手》（PizzaHelperUnited）已由团队成员 ShikiSuen 主导维护，戴藏龙本人 2026 年重心已转向 AI 编程工具插件与 Rust 桌面应用。',
    },
    steps: [
      {
        phase: '01 起点与约束',
        title: '财经本科零计算机背景，从自己玩游戏查体力的痛点切入',
        body: '本科就读中央财经大学国际经济与贸易专业，大二接触 Python，之后出于对 Apple 生态的兴趣从零自学 Swift。面对当时《原神》玩家必须反复打开游戏或笨重官方软件才能看体力恢复的痛点，决定用自己刚学的 iOS 小组件技术做一款极简工具。',
      },
      {
        phase: '02 零成本架构破局',
        title: '不建后端省掉全部服务器钱，靠“果味”视频与截图水印冷启动',
        body: '因为学生没有资金养后端，他采用纯客户端架构，直接对接官方及社区公开 API。产品上把“一屏截图即可分享角色/抽卡数据”并在灵动岛位置藏入小 Logo 水印，让用户的日常晒图自然变成裂变海报；同时在 B 站发布“果味”宣发视频，首条即冲上热门获 30 万播放。',
      },
      {
        phase: '03 从个人工具到跨国开源团队',
        title: '吸引 3 名核心开发者与多国译者，扩展至 11 种语言与 40% 海外用户',
        body: '随着口碑发酵，同好开发者与志愿翻译主动加入，成立披萨工作室（Pizza Studio），陆续扩展到《星穹铁道》并支持中、英、日、韩、法、俄等 11 种语言，通过 Discord、QQ 频道、Telegram 维护全球玩家社群，并写下 5 篇系统化《产品自我拆解文档》。',
      },
      {
        phase: '04 学科跨界与持续迭代',
        title: '把财经专业的复式记账做成 WWDC 获奖作，2026 继续转向 AI 与 Rust',
        body: '2023 年他没有重复做游戏工具，而是结合自己的财会专业功底开发了复式记账教学应用 DebitCredit，斩获 Apple WWDC23 Swift 学生挑战赛优胜奖并获 Tim Cook 评价。赴南加州大学（USC）攻读分析学硕士后，2026 年仍在 GitHub 活跃产出 AI Agent 可视化工具与 Rust 桌面应用。',
      },
    ],
    pitfalls: [
      {
        title: '依附单一游戏大厂生态与个人账号的维护瓶颈',
        body: '第三方游戏工具高度依赖官方 API 接口变动，且长期挂在个人 Apple 开发者账号下更新不便；最终旧版《披萨小助手》不得不停更并引导用户迁移至工作室新引擎《拿铁小助手》。',
      },
      {
        title: '面对官方竞品正面重叠时的取舍压力',
        body: '几乎全部核心功能都与官方《米游社》和小程序《提瓦特小助手》重叠，他没有试图做大而全的社区，而是死磕“Apple 原生小组件、灵动岛、一屏截图分享”这三个官方最不愿精雕细琢的体验切口。',
      },
      {
        title: '纯开源用爱发电无法直接转化为现金流',
        body: '非盈利开源换来了极快传播、免审合规缓冲与顶级履历，但若目标是直接靠作品赚取学费或生活费，需要提前设计好付费增值层或独立 SaaS/买断产品。',
      },
    ],
    toolkit: [
      { label: '核心技术栈', value: 'Swift / SwiftUI（Apple 全平台）→ 2026 扩展至 Rust (GPUI) 与 AI Agent 插件' },
      { label: '低成本架构', value: '零自建后端，纯客户端调用公开 API + GitHub 托管开源数据与代码' },
      { label: '自然增长飞轮', value: '一屏截图自带灵动岛 Logo 水印 + B 站果味宣发视频 + Discord/QQ 频道社群' },
      { label: '沉淀习惯', value: '给自己的开源产品写完整《产品自我拆解文档》，把代码作品二次转化为产品经理级资产' },
    ],
    tryThis: '如果你是在校生，先别空想宏大创业计划：从你每天高频打开的一款软件或一门专业课里，挑出一个“官方做得太笨重、但有公开接口或明确规则”的小痛点，花 3 周做一个零后端成本的极简工具发到 B 站或 GitHub。',
    sources: [
      { title: '作品介绍——「披萨小助手」系列游戏工具 App', url: 'https://i.daicanglong.top/projects/pizza-helper-intro', platform: '本人博客', date: '2024.01' },
      { title: '原神披萨小助手产品自我拆解（一、定位与规划 / 四、获客）', url: 'https://i.daicanglong.top/blogs/gi-product-dismantle-1', platform: '本人博客', date: '2024.01' },
      { title: '作品介绍——「DebitCredit」记账工具 App', url: 'https://i.daicanglong.top/projects/debitcredit-intro', platform: '本人博客', date: '2024.01' },
      { title: 'Swift 学生挑战赛的中国身影：专访获奖者戴藏龙', url: 'https://sspai.com/post/80253', platform: '少数派', date: '2023.06' },
      { title: '这位被苹果点赞的学生开发者，接触编程还不到一年', url: 'https://www.ifanr.com/1551410', platform: '爱范儿', date: '2023.06' },
      { title: 'GitHub 个人主页（CanglongCl）与开源演进仓库（PizzaHelperUnited）', url: 'https://github.com/CanglongCl', platform: 'GitHub', date: '2026.12 活跃' },
    ],
    verifiedAt: '2026-12-20',
  },
  {
    slug: 'huanxi-run',
    name: '欢喜',
    alias: 'sspai @xiexie',
    role: '30+ 互联网软件工程师、奶爸，长期跑者与「物念」「加一」作者',
    category: '身体与精力重塑',
    filterGroup: '日常习惯',
    stage: '0→1 已跑通',
    originTags: ['早9晚21', '通勤80分钟', '带娃奶爸', '全网核验'],
    headline: '从停练 3 年重启一年跑下 1,000 公里，再把同一套克制量化系统做成了两款独立产品',
    cardWorks: '1,000 KM 跑步 · 物念 · 加一',
    cardSummary: '早 9 晚 21 带娃奶爸靠早起重启体能系统，随后利用业余时间先后上线物品成本工具与 iOS 量化记录应用。',
    cardFacts: [
      ['年度跑量', '1,000 KM'],
      ['物念用户', '1,000+'],
      ['付费转化', '约 5%'],
    ],
    profiles: [
      { label: '物念（作品）', url: 'https://www.huanxi.pub' },
      { label: '加一（App Store）', url: 'https://apps.apple.com/cn/app/%E5%8A%A0%E4%B8%80-%E6%83%B3%E6%B3%95%E9%87%8F%E5%8C%96%E4%B8%8E%E5%86%B3%E7%AD%96%E5%8A%A9%E6%89%8B/id6743779457' },
      { label: '少数派专栏', url: 'https://sspai.com/post/78278' },
    ],
    works: [
      {
        name: '年度体能重塑：10 个月跑下 1,000 KM',
        tagline: '在早 9 晚 19–21、往返通勤 80 分钟、带 3 岁女儿的硬约束下，把早起跑步跑成无需意志力的日常系统。',
        status: '成果凭证',
        metric: '2022.02–12 跑完 1,000 KM · 累计 1,256 KM',
        url: 'https://sspai.com/post/78278',
        note: '每周 3–4 次、每次 6–8 KM；公开坦诚 9 月夏训受伤、12 月因新冠差 24 KM 未达 1,024 目标',
      },
      {
        name: '物念（huanxi.pub）',
        tagline: '极简物品使用成本追踪网站，用“单次使用成本”与购物清单帮普通人对抗冲动消费。',
        status: '主力在跑',
        metric: '2 个月破 1,000+ 用户 · ~5% 付费转化',
        url: 'https://www.huanxi.pub',
        note: '2025.01 下班业余 1–2 周上线，少数派首页推荐峰值 136 人同时在线，会员收入已覆盖数年服务器开支',
      },
      {
        name: '加一 · 想法量化与决策助手（iOS）',
        tagline: 'Local-First 本地优先的纯记录 iOS App，支持量化闪念/决策倾向、Obsidian/flomo 迁移与自带 DeepSeek Key。',
        status: '持续迭代',
        metric: '下班业余历时 10 个月正式上架 App Store',
        url: 'https://apps.apple.com/cn/app/%E5%8A%A0%E4%B8%80-%E6%83%B3%E6%B3%95%E9%87%8F%E5%8C%96%E4%B8%8E%E5%86%B3%E7%AD%96%E5%8A%A9%E6%89%8B/id6743779457',
        note: '2025.06 立项、2026.02 完整发布，主打零云端围墙与数据自主权',
      },
    ],
    ledger: {
      title: '真实投入产出账 · 时间 / 成本与副业自洽',
      asOf: '追踪 2022.07–2026.02 少数派全部 13 篇公开文章与在线产品核验',
      items: [
        {
          label: '体能硬产出',
          value: '10 个月 1,000 KM',
          detail: '停练 3 年后重启，早起跑一休一，不占晚上陪家人时间',
          tone: 'accent',
        },
        {
          label: '运动现金成本',
          value: '约 2,000–3,000 元',
          detail: '100 元迪卡侬鞋起步 → 500KM 换亚瑟士 → 700KM 买佳明，0 健身房年卡',
        },
        {
          label: '业余产品变现',
          value: '覆盖数年服务器',
          detail: '「物念」1,000+ 用户中约 5% 购买月/年/终身会员（未披露具体人民币总额）',
        },
        {
          label: '真实时间置换',
          value: '戒掉下班打游戏',
          detail: '用早起 1 小时 + 下班原刷《王者荣耀》的碎片时间跑通锻炼与两款产品',
        },
      ],
      caveat: '欢喜为在职工程师，未披露「物念」「加一」的具体人民币净利总额，仅在 2025.03 复盘中明确披露“总用户破 1,000、付费会员占比约 5%、收入已够买几年低配服务器”。本档案如实保留口径，不做反推夸大。',
    },
    verdict: {
      summary: '欢喜最打动普通打工人的地方，不是“年入百万”也不是“全马破三”，而是他用整整四年证明了一条极其稳健的向上链条：先靠早起跑步把被工作和带娃挤扁的身体与独处时间抢回来，再把同一套“低启动门槛、克制量化、和自己比长度”的系统复制到下班后的独立开发上。你从他身上看不到焦虑和内卷，看到的是一个普通中年程序员如何用零花钱级成本，把自己过成持续产出的独立个体。',
      correction: '本站旧档案只抓了他 2023 年的 1 篇跑步文章，把它归在“日常习惯”里当成单次打卡。拉通他 2022–2026 在少数派的 13 篇文章及独立站点后才看到完整全貌——跑步只是他重塑生活秩序的第一步，2025–2026 他已经顺着同一套极简量化思维，在职做出了「物念」和「加一」两款真实上线的产品。',
    },
    steps: [
      {
        phase: '01 起点与硬约束',
        title: '早 9 晚 21、通勤 80 分钟、带 3 岁女儿：先承认条件不好，只选门槛最低的运动',
        body: '2019–2021 几乎停练三年，家庭上有老下有小，工作压力大。他给自己定了四条选运动铁律：执行简单、可独自完成、花钱少、不打扰家人——于是直接排除了依赖球友的球类和昂贵健身房，锁定门槛最低的跑步，并把真正动机诚实写下来：“每天赚 1 小时不被打扰的独处放空”。',
      },
      {
        phase: '02 计划拆解与早起系统',
        title: '把 1,024 KM 拆成“早起 + 跑一休一”，用里程碑奖励替代死磕意志力',
        body: '把全年目标拆成每月 100 KM、每周 3–4 次、每次 6–8 KM。发现晚上要陪家人且极易被加班打断后，果断全部挪到早起执行。同时设置分阶段正反馈：从 100 多元迪卡侬跑鞋起步，跑满 500 KM 奖励亚瑟士跑鞋，目标 1,000 KM 换佳明手表（700 KM 趁老用户优惠券提前入手）。',
      },
      {
        phase: '03 把秩序延伸到业余创造',
        title: '2025 年初用下班时间 2 周做出「物念」，借少数派首页突破千名用户',
        body: '体能与生活节奏稳住后，他把原本下班刷《王者荣耀》和《荒野乱斗》的碎片时间用来做解决自家痛点的小工具。2025 年 1 月上线「物念」，2 月 17 日靠一篇真诚的 2.0 升级文章登上少数派首页，1 小时注册 86 人、几天破 1,000 用户，约 5% 用户付费直接覆盖了未来几年的服务器成本。',
      },
      {
        phase: '04 流量退潮后的长期主义',
        title: '接受每日个位数新增，再花 10 个月打磨出纯本地 iOS 应用「加一」',
        body: '首页热度消退后，他坦承自己曾因每天只剩几个新用户而 emo，但很快回归初心——不靠爆量焦虑驱动，而是按自己的节奏在 2025.06–2026.02 历时 10 个月，用 AI 辅助独立做出并上架了 Local-First iOS 记录应用「加一」。',
      },
    ],
    pitfalls: [
      {
        title: '9 月逞强夏训受伤 + 扁平足硬穿平价鞋引发足底筋膜炎',
        body: '前期贪省钱穿一两百元的普通跑鞋，直到得了足底筋膜炎才换上支撑跑鞋；9 月又自发“夏训”测极限直接跑伤。他的复盘很实在：“和自己比健康，和时间比长度，感觉不对立刻停。”',
      },
      {
        title: '计划被打乱时曾把坏情绪带给家人',
        body: '刚开始制定严格跑步计划时，一旦因家里临时有事被迫中断就会不高兴。后来他彻底修正了心态：家人替你兜底家务才让你有空出门跑步，计划中断时绝不抱怨，顺手动态调整即可。',
      },
      {
        title: '爆款推荐退潮后的落差与低配服务器惊魂',
        body: '「物念」靠少数派首页冲上 136 人同时在线那晚，他正发着烧，还得通宵给“已婚男人零花钱买的超低配服务器”加缓存防宕机；两天后流量回落到每天个位数也曾陷入自我怀疑。学会“把小工具当长期小伙伴而不是暴富彩票”，才稳住了后续 10 个月做「加一」的心态。',
      },
    ],
    toolkit: [
      { label: '运动铁律', value: '早起执行 + 跑一休一 + 每周增量 ≤ 10% + 500KM/1000KM 阶段奖励' },
      { label: '跑步装备', value: '迪卡侬入门鞋 → 亚瑟士 GT2000-10（扁平足支撑）→ 佳明 FR255' },
      { label: '产品原则', value: '先做个能用的垃圾出来、极低服务器成本、Local-First 不搞数据围墙' },
      { label: '思考与记录', value: 'Obsidian（长文与复杂问题）+ 自研「加一」（捕捉日常起心动念）' },
    ],
    tryThis: '先别办年卡，也别立宏大计划：下周挑出 2 个家人认可的早晨（或固定早起 40 分钟），选一项“出门就能做、不依赖别人、不花钱”的运动，并在日历上只记录“本周实际出门了几次”。',
    sources: [
      { title: '我是如何一年跑下 1000KM 的？', url: 'https://sspai.com/post/78278', platform: '少数派', date: '2023.02' },
      { title: '从 60 到 1000，再回到日常：我在工作之余做“物念”的两个月', url: 'https://sspai.com/post/96860', platform: '少数派', date: '2025.03' },
      { title: '历时 10 个月，我开发了个不一样的记录 APP（「加一」）', url: 'https://sspai.com/post/105856', platform: '少数派', date: '2026.02' },
      { title: '物念 · 物品使用成本管理工具（在线产品）', url: 'https://www.huanxi.pub', platform: '官方产品', date: '2026.12 核验' },
      { title: '加一 - 想法量化与决策助手（App Store）', url: 'https://apps.apple.com/cn/app/%E5%8A%A0%E4%B8%80-%E6%83%B3%E6%B3%95%E9%87%8F%E5%8C%96%E4%B8%8E%E5%86%B3%E7%AD%96%E5%8A%A9%E6%89%8B/id6743779457', platform: 'App Store', date: '2026.02' },
    ],
    verifiedAt: '2026-12-20',
  },
];

const DOSSIER_BY_SLUG = new Map(PERSON_DOSSIERS.map((d) => [d.slug, d]));

export function getPersonDossier(slug: string): PersonDossier | undefined {
  return DOSSIER_BY_SLUG.get(slug);
}
