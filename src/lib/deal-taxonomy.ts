import type { Candidate } from './deal-candidates.ts';
import type { Deal } from './deals.ts';
import type { Resource } from './free-resources.ts';

export const categories = {
  ai:      ['AI 模型',         'AI 模型与多模态能力'],
  data:    ['抓取与搜索',       '联网搜索与外部数据抓取'],
  compute: ['托管与服务器',     '前端托管、后端计算与服务器'],
  storage: ['Supabase 与存储', 'Supabase、数据库与图床存储'],
  reach:   ['短信·邮件·登录',   '手机短信、邮件发送与身份鉴权'],
  ops:     ['监控与构建',       '监控告警、流量分析与 CI 构建'],
} as const;

export type Group = keyof typeof categories;

export const domainSubDimensions = {
  ai:      ['LLM API', '语音识别与合成', '机器翻译', '其他 AI 能力'],
  data:    ['网页抓取', 'AI 联网搜索', '垂直基础数据'],
  compute: ['前端与边缘托管', 'Serverless 函数', '常驻容器 PaaS', '独立云服务器 ECS'],
  storage: ['Supabase / BaaS', '云数据库', 'Redis / KV 缓存', '对象存储与图床'],
  reach:   ['手机短信验证码', '邮件发送', '用户登录 Auth'],
  ops:     ['报错与运维告警', '流量与行为分析', '代码与 CI 构建'],
} as const satisfies Record<Group, readonly string[]>;

export type SubDimension = (typeof domainSubDimensions)[Group][number];

export type CapacityLevel = 'L3' | 'L2' | 'L1' | 'L0' | 'pending';

export const capacityLabels: Record<CapacityLevel, string> = {
  L3: 'L3 · 商业化生产',
  L2: 'L2 · 小产品 MVP',
  L1: 'L1 · 个人站/博客',
  L0: 'L0 · 联调/自用',
  pending: '待核验评估',
};

export const capacityRank: Record<CapacityLevel, number> = {
  L3: 0,
  L2: 1,
  L1: 2,
  L0: 3,
  pending: 4,
};

export const subDimensionRank: Record<string, number> = Object.fromEntries(
  (Object.keys(domainSubDimensions) as Group[]).flatMap((g, gi) =>
    domainSubDimensions[g].map((sub, si) => [sub, gi * 10 + si])
  )
);

export interface CompareTable {
  title: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
  footnote?: string;
}

export interface BarrelBreakdown {
  equivalent: string;
  plank: string;
  overageRule: string;
  upgrade: string;
}

export interface VerdictTag {
  label: string;
  tone: 'strict' | 'good' | 'warn';
}

export interface VerdictMetric {
  label: string;
  value: string;
  sub: string;
  muted?: boolean;
}

export interface DealVerdictCard {
  badge: string;
  tone: 'good' | 'warn' | 'muted';
  headline: string;
  metrics: readonly VerdictMetric[];
  tags: readonly VerdictTag[];
  overage: string;
}

export interface VerifiedTaxonomyProfile {
  group: Group;
  sub: SubDimension;
  level: Exclude<CapacityLevel, 'pending'>;
  plankCell: string;
  verdict?: DealVerdictCard;
  barrel: BarrelBreakdown;
  compare: CompareTable;
}

export const domainGuidance: Record<Group, string> = {
  ai: 'LLM API 统一折算为 Flash 档（主力轻量）与 Pro 档（旗舰推理）免费调用次数，直接标明有无优惠、对应模型与硬性领取条件',
  data: '网页抓取与联网搜索免费配额偏紧，建议加服务端缓存放大可用量级',
  compute: '严格区分静态边缘 Pages、Serverless 函数、常驻容器（留意闲置休眠）与独立 ECS 云主机',
  storage: '单独列出 Supabase 一体化 BaaS；国内对象存储免图片处理费通常不免外网下行流量费',
  reach: '国内个人几乎无持续免费的手机验证码短信（运维告警短信在「监控与构建」），MVP 建议优先用邮箱验证',
  ops: '前端监控、1000 条/月运维报警短信与云效 CI 构建配额充裕，多数可直接承载商业化生产',
};

export const subDimensionEmptyAdvice: Partial<Record<SubDimension, string>> = {
  '手机短信验证码': '国内三大云几乎无面向个人的持续月免验证码短信，且个人无企业资质极难过短信签名审核（站内 1,000 条免费短信均为「监控与构建」下的运维本人报警短信）。MVP 建议改用邮箱验证码（可切至「海外」查看 Resend / Brevo）或微信/小程序授权。',
  '邮件发送': '国内个人直发事务邮件免费渠道极少；切换到「海外」可查看 Resend（3,000 封/月·限 100 封/天）、Brevo（300 封/天）、Mailjet 等主流发信服务。',
  '用户登录 Auth': '独立身份鉴权服务（如 Clerk 1 万 MAU、Auth0）主要集中在「海外」目录；若使用 Supabase，其免费档亦自带 5 万 MAU 登录鉴权。',
  '独立云服务器 ECS': '国内云厂商几乎无个人永久免费 24h 云主机（多为新客短期试用或 68~99 元/年普惠机）。若追求长期 0 元建议拆分为「前端与边缘托管 + Serverless 函数」，或切至「海外」查看 Azure 学生 100 美元云金与 Oracle Cloud。',
  '常驻容器 PaaS': '免费常驻 Docker 容器托管（如 Render、Koyeb）主要位于「海外」目录，注意免费档普遍有 15 分钟无访问休眠与冷启动延迟。',
  'Supabase / BaaS': 'Supabase 官方免费云（含 500MB Postgres + 5 万 MAU 登录 + 1GB 存储，注意 7 天零访问自动暂停）及 Appwrite 等一体化 BaaS 位于「海外」目录，可一键切换查看。',
  '云数据库': 'Neon、Cloudflare D1、MongoDB Atlas 等免费 Serverless 数据库主要位于「海外」目录，可切换地区查看。',
  'Redis / KV 缓存': 'Upstash Redis 等独立免费 Serverless 缓存服务位于「海外」目录（国内阿里云 ESA Pages 套餐内亦自带 1GB 边缘 KV）。',
  '网页抓取': 'Firecrawl、Jina Reader、Apify 等网页正文提取与无头抓取服务位于「海外」目录，可切换地区查看。',
  'AI 联网搜索': 'Tavily（1,000 次/月）、Serper 等 Agent 专用联网搜索接口位于「海外」目录，可切换地区查看。',
};

const ALI_OCR_COMPARE = (apiLabel: string): CompareTable => ({
  title: '阿里云官方免费额度与超额计费对比',
  columns: ['接口与计费维度', '免费档配额', '官方统计与超额规则'],
  rows: [
    [apiLabel, '200 次 / 月', '按单个 API 独立统计，当月有效、月底清零不结转'],
    ['OCR 统一识别接口', '200 次 / 月', '各子类型共享 200 次/月免费调用'],
    ['超出免费额度后', '无硬封顶停服', '自动转按量后付费或抵扣预付费资源包，上线务必配限流'],
  ],
});

const RESOURCE_PROFILES: Record<string, VerifiedTaxonomyProfile> = {
  'ali-mt': {
    group: 'ai',
    sub: '机器翻译',
    level: 'L2',
    plankCell: '实名 · 主子号共享 · 含标签计字',
    barrel: {
      equivalent: '100 万字符/月 ≈ 600~800 篇千字技术文章（日均约 3.3 万字符）',
      plank: '源语言空格、标点与 HTML 标签均计入字符；主子账号共享额度',
      overageRule: '扣费顺序：免费 100 万字符 → 资源包 → 按量后付费（50 元/百万字符），不断服',
      upgrade: '多语言静态博客可长期 0 元；商业化插件/SaaS 必须加单用户日限额防刷账单',
    },
    compare: {
      title: '官方机器翻译通用版档位与资源包对比',
      columns: ['计费方式', '包含额度 / 规格', '官方价格与规则'],
      rows: [
        ['每月免费额度', '100 万字符 / 月', '0 元（主子账号共享，按月重置）'],
        ['按量后付费', '超出 100 万字符部分', '50 元 / 百万字符（实时按源语言字符计）'],
        ['预付费一千万资源包', '1,000 万字符（1 年有效）', '480 元（折合 48 元 / 百万字符）'],
        ['预付费一亿资源包', '1 亿字符（1 年有效）', '3,800 元（折合 38 元 / 百万字符）'],
      ],
      footnote: '计费口径：汉字、英文字母、空格、标点符号及 HTML 标签均按 1 个源语言字符计费。',
    },
  },
  'tc-asr': {
    group: 'ai',
    sub: '语音识别与合成',
    level: 'L2',
    plankCell: '实名满18岁 · 区分短语音与长录音',
    barrel: {
      equivalent: '一句话短语音日均 ~166 次 + 另享录音文件转写 10 小时/月',
      plank: '一句话识别（≤60s）与长录音文件使用独立免费账本，不可混算',
      overageRule: '默认按 免费资源包 → 付费资源包 → 后付费 结算；不用超额时请确认关闭后付费',
      upgrade: '足够支撑语音笔记、播客摘要等小产品冷启动；放量后按需叠加预付费时长包',
    },
    compare: {
      title: '官方语音识别各子产品每月免费额度对比',
      columns: ['官方识别子服务', '每月免费额度', '计量口径与超额规则'],
      rows: [
        ['一句话识别（≤60 秒短语音）', '5,000 次 / 月', '按识别成功次数计；超出扣资源包或后付费'],
        ['录音文件识别（标准版）', '10 小时 / 月', '按识别成功音频时长计'],
        ['录音文件识别（极速版）', '5 小时 / 月', '按识别成功音频时长计'],
        ['实时语音识别 / 语音流异步识别', '各 5 小时 / 月', '扣费优先级：免费包 > 付费资源包 > 后付费'],
      ],
    },
  },
  'ali-doc': {
    group: 'ai',
    sub: '其他 AI 能力',
    level: 'L2',
    plankCell: '实名 · 仅限图文文档大模型版',
    barrel: {
      equivalent: '3,000 页/月 ≈ 每天免费结构化解析 100 页 PDF / 图文文档',
      plank: '月度免费池仅限「文档解析（大模型版）图文文档」，音视频与格式转换另计',
      overageRule: '超出 3,000 页/月后自动转按量后付费，服务不中断',
      upgrade: '非常适合 RAG 知识库与 AI 阅读器 MVP 冷启动；面向公网开放需限制单用户上传页数',
    },
    compare: {
      title: '官方文档理解免费额度与计费边界对比',
      columns: ['能力模块', '免费额度', '刷新周期与超额规则'],
      rows: [
        ['文档解析（大模型版 · 图文文档）', '3,000 页 / 月', '按月刷新；超出部分自动转按量后付费'],
        ['音视频文档解析', '一次性体验额度', '仅首次赠送，不按月重置'],
        ['其他传统解析与格式转换产品', '无月免额度', '独立计费，不共享 3,000 页月度额度'],
      ],
    },
  },
  'tc-ocr': {
    group: 'ai',
    sub: '其他 AI 能力',
    level: 'L1',
    plankCell: '实名满18岁 · 日均33次 · 同包共享',
    barrel: {
      equivalent: '1,000 次/月 ≈ 每天约 33 次识别（常规印刷体/卡证/票据共享）',
      plank: '同一共享资源包下开通多个 OCR 子接口会共用这 1,000 次/月配额',
      overageRule: '当月有效不结转；超额扣付费资源包或转后付费（可在控制台核对后付费开关）',
      upgrade: '适合个人工具与低频内部后台；C 端高频拍照产品上线即需购买预付费次数包',
    },
    compare: {
      title: '官方文字识别 OCR 免费资源包分组对比',
      columns: ['官方接口分组', '免费额度', '发放周期与共享规则'],
      rows: [
        ['通用印刷体 / 卡证 / 票据 / 二维码等常规组', '1,000 次 / 月', '每月 1 号自动发放，同组多接口共享，当月有效'],
        ['手写作文 / 公式 / 试题 / 文档抽取 / 门头照等', '1,000 次（一次性）', '首次开通发放 1 次，有效期 1 年'],
        ['增值税发票核验', '50 次（一次性）', '首次开通发放 1 次，有效期 5 年'],
      ],
    },
  },
  'tc-ft': {
    group: 'ai',
    sub: '其他 AI 能力',
    level: 'L1',
    plankCell: '实名 · 日均33次 · 当月有效',
    barrel: {
      equivalent: '人像动漫化等 4 个子项各享 1,000 次/月（日均约 33 张图）',
      plank: '日均配额偏小，公网裂变活动极易单日打穿免费包',
      overageRule: '结算优先级：免费资源包 → 付费资源包 → 按量后付费',
      upgrade: '适合小程序原型验证或个人趣味站点；商业活动投放前需预购资源包并加每日上限',
    },
    compare: {
      title: '官方人像变换各子项每月免费额度对比',
      columns: ['官方子服务名称', '每月免费额度', '有效期与结算顺序'],
      rows: [
        ['人像动漫化', '1,000 次 / 月', '当月有效，每月均自动发放资源包'],
        ['人脸性别转换 / 人脸年龄变化', '各 1,000 次 / 月', '当月有效，每月均自动发放资源包'],
        ['人像渐变', '1,000 次 / 月', '免费资源包 → 付费资源包 → 按量计费'],
      ],
    },
  },
  'ali-ocr': {
    group: 'ai',
    sub: '其他 AI 能力',
    level: 'L0',
    plankCell: '实名 · 日均仅6次 · 单接口独立计',
    barrel: {
      equivalent: '200 次/月 ≈ 每天仅约 6 次调用，仅够本地脚本或接口联调',
      plank: '配额极小（日均 6 次），无法直接支撑公网多用户使用',
      overageRule: '超出 200 次后转按量后付费或抵扣资源包，月底未用额度清零',
      upgrade: '仅作开发联调与极低频自用；线上产品建议对比如腾讯云 OCR（1,000 次/月）或买资源包',
    },
    compare: ALI_OCR_COMPARE('通用文字识别各单接口（全文/表格/手写等）'),
  },
  'qw-weather': {
    group: 'data',
    sub: '垂直基础数据',
    level: 'L2',
    plankCell: '个人账号 · 需标注来源 · 超额按量',
    barrel: {
      equivalent: '50,000 次/月 ≈ 日均 1,660 次请求（按城市缓存 30 分钟可服务数万 DAU）',
      plank: '需按条款注明数据来源；台风、海洋、太阳辐射等专项组不享此免费池',
      overageRule: '超出 5 万次/月后按自然月阶梯累进计费（0.0007 元/次起，最小账单 0.01 元）',
      upgrade: '服务端按城市/小时做一层缓存即可长期 0 元支撑中小型工具产品',
    },
    compare: {
      title: '和风天气官方价格分组与阶梯计费对比',
      columns: ['官方价格分组', '每月免费额度', '超出后计费标准'],
      rows: [
        ['天气和基础服务（实时/预报/指数/空气/GeoAPI）', '50,000 次 / 月', '0 元；超出按月阶梯按量（0.0007 元/次起）'],
        ['台风 / 海洋 / 太阳辐射等专项数据组', '0 次（不共享基础池）', '按对应价格组独立按量计费'],
        ['账单结算规则', '按自然月累进阶梯', '每小时出账，不足 0.01 元按 0.01 元计'],
      ],
    },
  },
  'ali-esa': {
    group: 'compute',
    sub: '前端与边缘托管',
    level: 'L1',
    plankCell: '需备案域名 · 用尽直接停服/无SLA',
    barrel: {
      equivalent: '100 Credits/月 ≈ 166 分钟构建 或 400 万次边缘函数（纯静态访问不扣函数分）',
      plank: '免费版无 SLA 且 Credits 用尽瞬间直接停服（不自动转按量）；KV 存满 1GB 月耗 360 分',
      overageRule: '免费版用尽即停止服务（0 欠费风险），下月刷新或升级套餐后恢复',
      upgrade: '个人博客与作品集长期 0 元绝佳选择；正式商业化产品务必升 39.9 元/月高级版买 99.95% SLA 与按量不断服兜底',
    },
    compare: {
      title: '阿里云 ESA 计算 AI 套餐官方三档差异对比',
      columns: ['官方对比项', '免费版', '高级版（商业化拐点）', '企业版'],
      rows: [
        ['订阅价格', '0 元 / 月', '39.9 元 / 月', '199 元 / 月'],
        ['每月赠送 Credits', '100 Credits', '200 Credits', '1,000 Credits'],
        ['资源用量付费方式', '额度内使用，用尽直接停服，不转按量', '优先抵扣赠送额度，用尽转按量付费', '优先抵扣赠送额度，用尽转按量付费'],
        ['应用 / 构建并发 / KV 配额', '10 应用 · 1 并发 · 1 个 1GB KV', '100 应用 · 6 并发 · 10 个 1GB KV', '可定制'],
        ['SLA 与节点调度', '无 SLA 承诺 · 基础节点', '99.95% SLA · 更广更优调度', '99.95% SLA · 更广更优调度'],
        ['官方适用场景', '学习、个人博客、作品展示、AI 应用验证', '团队开发、SaaS 应用、企业营销网站', '企业级高流量与定制容量平台'],
      ],
      footnote: '官方 Credits 抵扣汇率：边缘函数 25 Credits/百万次（5元） · 构建 0.6 Credits/分钟（0.12元） · KV 读 3.5/百万次 · KV 写 32.5/百万次 · KV 存储 0.5/GB/小时。',
    },
  },
  'tc-pages': {
    group: 'compute',
    sub: '前端与边缘托管',
    level: 'L3',
    plankCell: '大陆区需备案域名 · 函数与构建定额',
    barrel: {
      equivalent: '静态与安全加速流量/请求不限量，可承载日均数万 PV 的国内直连站点',
      plank: '中国大陆可用区绑定自定义域名须完成 ICP 备案；系统默认预览链接有时效限制',
      overageRule: '静态加速流量长期免费不限量；边缘函数、KV 存储与项目构建按控制台月度定额限制',
      upgrade: '已备案的独立站、商业官网与高流量内容博客可直接作为国内主力生产托管长期 0 元使用',
    },
    compare: {
      title: '腾讯云 EdgeOne Pages 长期免费版权益与边界对比',
      columns: ['官方资源项', '长期免费版配额', '运行规则与限制边界'],
      rows: [
        ['网站安全加速流量与请求数', '不限量', '含平台级基础安全防护与多维访问指标分析'],
        ['支持应用形态', '静态站 / SPA / Next.js 等全栈', '集成 Edge Functions、Node Functions 与 KV 存储'],
        ['函数调用 / KV 存储 / 构建次数', '每月定额免费配额', '按项目/账号限额，实时余量以 Pages 控制台概览为准'],
        ['自定义域名与 HTTPS', '免费自动签发 SSL 证书', '中国大陆可用区须绑定已完成工信部 ICP 备案的域名'],
      ],
    },
  },
  'hw-fg': {
    group: 'compute',
    sub: 'Serverless 函数',
    level: 'L2',
    plankCell: '个人实名 · 主子号共享 · 无常驻进程',
    barrel: {
      equivalent: '100 万次请求 + 40 万 GB·秒/月（折合 512MB 内存函数每月免费运行 80 万秒）',
      plank: '无常驻进程与本地持久磁盘；预留实例空闲时间不计入免费额度',
      overageRule: '自然月重置，主子账户共享；超出部分或关联公网流量/存储服务按需计费',
      upgrade: '足够承载 DAU 1,000~3,000 级轻量 API 后端、Webhook 与定时任务；建议设置并发上限与预算提醒',
    },
    compare: {
      title: '华为云函数工作流官方免费额度与内存折算对比',
      columns: ['官方计量项', '每月免费额度', '不同内存折算与超额规则'],
      rows: [
        ['函数请求调用次数', '100 万次 / 月', '主子账户共享，自然月月初清零重置'],
        ['执行时间计量（总池）', '400,000 GB·秒 / 月', '128MB 可跑 320 万秒 · 512MB 可跑 80 万秒 · 1GB 可跑 40 万秒'],
        ['标准函数流节点执行', '5,000 次 / 月', '超出免费池及预留实例空闲时长、依赖云资源另行按需计费'],
      ],
    },
  },
  'tc-ci': {
    group: 'storage',
    sub: '对象存储与图床',
    level: 'L2',
    plankCell: '实名需配COS · 免处理费不免外网流量',
    barrel: {
      equivalent: '每月免费缩放、裁剪、水印、转 WebP 处理高达 10 TB 的基础图片数据',
      plank: '头号防坑：仅免「基础图片处理费」，图片存放在 COS 的容量费与外网下行/CDN 流量费单独计费',
      overageRule: '超出 10 TB/月处理量或调用盲水印/抠图等高级处理接口时按量付费',
      upgrade: '国内产品做自动缩略图/WebP 转换极省钱，但务必在 COS 开启 Referer 防盗链防止被刷流量账单',
    },
    compare: {
      title: '腾讯云数据万象免费范围与 COS 关联计费边界对比',
      columns: ['计费组成项', '每月免费额度', '实际账单边界（必看）'],
      rows: [
        ['基础图片处理（缩放/裁剪/转码/水印）', '10 TB / 月', '面向公有云地域所有用户每月发放，超额按量付费'],
        ['高级图片处理（盲水印/修复/智能抠图等）', '0（不含在 10 TB 内）', '按调用次数或处理规格独立计费'],
        ['COS 对象存储空间 & 外网下行/CDN 流量', '不含在此项免费额度内', '用户访问图片产生的外网流量按 COS/CDN 标准计费'],
      ],
    },
  },
  'ali-devops': {
    group: 'ops',
    sub: '代码与 CI 构建',
    level: 'L3',
    plankCell: '实名需开按量 · 个人模式 · 同号共享',
    barrel: {
      equivalent: '20 GiB Git 仓库 + 3,000 核分/月（2 核机器每次构建 5 分钟可免费发版 300 次/月）',
      plank: '开通前需同意按量计费协议；同一阿里云账号下多组织共享同一份额度',
      overageRule: '个人使用模式下在免费额度内 0 元；超出存储/核分或启用企业协作高级席位产生费用',
      upgrade: '从个人项目到中小型商业团队的日常私有代码托管与自动化部署均可长期 0 元覆盖',
    },
    compare: {
      title: '阿里云云效 Region 版官方免费研发资源清单对比',
      columns: ['官方研发资源类型', '账号免费额度', '核算公式与超额规则'],
      rows: [
        ['代码 Git 存储资源', '20 GiB', '同账号下多组织合并计算（不含回收站）'],
        ['代码 LFS 存储 / 制品库存储', '20 GiB LFS + 10 GiB 制品库', '制品库包含回收站内制品存储总量'],
        ['流水线托管构建资源', '3,000 核分 / 月（每月 1 日重置）', '核分 = 分钟 × CPU核数 × 系数（默认集群 1，VPC 集群 0.8）'],
      ],
    },
  },
  'tc-rum': {
    group: 'ops',
    sub: '报错与运维告警',
    level: 'L3',
    plankCell: '实名满18岁 · 主号共享 · 超额按量',
    barrel: {
      equivalent: '50 万条上报/天（月均 1,500 万条），足够承载日均 3~5 万 PV 商业站点前端报错与性能监控',
      plank: '单个主账号下所有前端应用共享每日 50 万条额度；未设采样率时高流量站可能超额',
      overageRule: '超出每日 50 万条后按地域计费：广州地域 0.34 元/万条（境外地域 0.56 元/万条）',
      upgrade: '商业生产级前端监控可直接主力白嫖；流量增长后调低采样率（如 20%~50%）即可继续保持 0 成本',
    },
    compare: {
      title: '腾讯云前端性能监控 (RUM) 官方免费与按量单价对比',
      columns: ['计费模式 / 地域', '覆盖额度', '官方价格与规则'],
      rows: [
        ['主账号每日免费额度', '50 万条上报 / 天', '0 元（单主账号下多应用共享，按天重置）'],
        ['按量后付费 · 广州地域（国内业务）', '超出 50 万条/天部分', '0.34 元 / 万条上报数据量'],
        ['按量后付费 · 新加坡/硅谷（境外业务）', '超出 50 万条/天部分', '0.56 元 / 万条上报数据量'],
        ['预付费套餐包', '1 亿条 ~ 100 亿条', '较按量后付费享阶梯折扣优惠'],
      ],
    },
  },
  'ali-sls': {
    group: 'ops',
    sub: '报错与运维告警',
    level: 'L2',
    plankCell: '实名 · 仅限按使用功能计费模式',
    barrel: {
      equivalent: '存储、索引流量、读写流量各享 500 MB/月，够独立小产品集中排查后端异常日志',
      plank: '必须选「按使用功能计费」才享免费额（选「按写入数据量计费」无此免费档）；仅覆盖部分计费项',
      overageRule: '每月月底清零；超出 500 MB 或触发外网读取、活跃分片等其他计费项时按量扣费',
      upgrade: '适合小产品 MVP 核心错误日志归集；高吞吐全量访问日志建议设置采集过滤以免超额',
    },
    compare: {
      title: '阿里云日志服务 SLS 两种计费模式免费额度对比',
      columns: ['计费子项', '按使用功能计费（推荐开通）', '按写入数据量计费'],
      rows: [
        ['日志存储容量', '500 MB / 月 免费', '无此项免费额度'],
        ['日志索引流量', '500 MB / 月 免费', '合并按写入数据量计费'],
        ['读写流量', '500 MB / 月 免费', '按对应模式规则计费'],
        ['额度刷新与超额', '月底清零；超额及其他子项按量扣费', '全量按写入与保存周期计费'],
      ],
    },
  },
  'ali-cms': {
    group: 'ops',
    sub: '报错与运维告警',
    level: 'L3',
    plankCell: '实名 · 仅限运维报警（非用户验证码）',
    barrel: {
      equivalent: '每月 1,000 条服务器/接口异常手机报警短信 + 100 万次监控数据查询 API',
      plank: '严格锁定用于云监控报警联系人通知，绝对不能用于给终端用户发注册验证码短信',
      overageRule: '未开按量计费时额度用尽相关 API 停用（0 欠费）；已开按量计费则超额自动转按量扣费',
      upgrade: '任何线上生产项目的宕机/CPU 飙升手机短信报警均可长期 0 元封顶',
    },
    compare: {
      title: '阿里云基础云监控免费配额与按量模式对比',
      columns: ['官方监控计费项', '每月免费额度', '免费模式 vs 已开按量计费行为'],
      rows: [
        ['监控短信报警通知', '1,000 条 / 月', '仅限报警联系人接收；超额视是否开启按量计费而定'],
        ['指定查询监控数据 API', '100 万次 / 月', '免费模式用尽停用接口；按量模式下超额自动计费'],
        ['基础云监控开通费', '0 元（免开通直接使用）', '不含被监控的 ECS/数据库等云资源本身费用'],
      ],
    },
  },
  'tc-alert': {
    group: 'ops',
    sub: '报错与运维告警',
    level: 'L3',
    plankCell: '实名验手机 · 仅限运维告警 · 用尽停发',
    barrel: {
      equivalent: '每月 1,000 条免费运维告警短信，耗尽不产生欠费且微信/邮件告警照常运行',
      plank: '仅限给已验证的运维接收人发告警；云产品、APM、RUM、云拨测 4 类监控共享配额',
      overageRule: '余量 20%/10%/5%/0% 时自动短信提醒；耗尽后仅停发短信（不自动扣费），需自费买包才续发',
      upgrade: '配合前端监控 RUM 与云拨测，生产环境运维短信通知可长期 0 成本且零超额扣费风险',
    },
    compare: {
      title: '腾讯云可观测平台告警短信免费配额与增量阶梯价对比',
      columns: ['短信配额档位', '配额数量', '官方单价与规则'],
      rows: [
        ['每月免费配额', '1,000 条 / 月', '0 元（每月 1 号补充至 1,000 条，4 类监控累计共用）'],
        ['配额耗尽默认状态', '剩余 0 条', '停发短信不欠费；微信、邮件、电话渠道不受影响'],
        ['自费增量包（小额）', '1 条 / 100~499 条', '0.06 元/条（1条） · 0.052 元/条（100~499条）'],
        ['自费增量包（千条以上）', '≥ 1,000 条', '0.045 元/条（额外购买配额无使用期限，用完为止）'],
      ],
    },
  },
  'brevo-email': {
    group: 'reach',
    sub: '邮件发送',
    level: 'L2',
    plankCell: '免绑卡 · 部分邮件可能被判为垃圾邮件',
    barrel: {
      equivalent: '300 封/天（约 9,000 封/月，是 Resend 免费日限额的 3 倍）+ 10 万联系人容量',
      plank: '共用海外免费发信 IP 池，发往 QQ/163 邮箱部分邮件可能被判为垃圾邮件；底部带 Sent with Brevo 水印；新号事务 SMTP 可能需联系客服激活',
      overageRule: '达到每日 300 封上限后当日停止发送（未用完不结转），不自动产生欠费账单',
      upgrade: '务必绑定自有域名并配齐 SPF、DKIM 与 DMARC 记录且只发高打开率事务邮件；需取消每日上限可升 Starter（9 美元/月起）',
    },
    compare: {
      title: 'Brevo 官方免费版与 Starter 付费拐点差异对比',
      columns: ['官方对比项', 'Free（永久免费版）', 'Starter（首个付费拐点）'],
      rows: [
        ['订阅价格与绑卡门槛', '0 美元 / 月（无需绑定信用卡）', '9 美元 / 月起（或 97 美元 / 年）'],
        ['发送配额规则', '300 封 / 天（营销与事务共用，当日不结转）', '取消每日 300 封硬上限（5,000 封 / 月起）'],
        ['接入方式与联系人上限', 'REST API + SMTP Relay · 10 万联系人', 'REST API + SMTP Relay · 最高 50 万联系人'],
        ['品牌尾标与发信 IP', '强制带 Sent with Brevo 水印 · 共享发信 IP', '基础含水印（支持付费加购去水印与独立 IP）'],
        ['国内收件箱与激活提示', '新号首次发 SMTP 可能需联系支持激活；发国内邮箱须配 SPF/DKIM 防进垃圾箱', '同需域名认证；大批量商业发信建议配独立 IP'],
      ],
    },
  },
  'ms-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '必须阿里云实名 · 必须每天登录领券',
    verdict: {
      badge: '有优惠 · 需每日领券',
      tone: 'good',
      headline: '每天免费调用 125 次原生 DeepSeek-V4.1-Flash（按次固定扣 2 魔粒，不计单次 Token），但必须每天打开网页领券',
      metrics: [
        { label: 'Flash 档免费额度', value: '125 次 / 天', sub: '原生 DeepSeek-V4.1-Flash-1214' },
        { label: 'Pro 档免费额度', value: '0 次', sub: 'DeepSeek-V4-Pro 仅支持自带付费 Key', muted: true },
      ],
      tags: [
        { label: '必须阿里云实名', tone: 'strict' },
        { label: '必须验证个人邮箱', tone: 'strict' },
        { label: '必须每天登录网站领券', tone: 'strict' },
        { label: '24h 过期不累计', tone: 'warn' },
        { label: '限 1 并发 · 禁线上高并发商用', tone: 'warn' },
        { label: '超额 429 停用不扣钱', tone: 'good' },
      ],
      overage: '魔粒用尽或超过 1 并发直接返回 HTTP 429，0 自动扣费风险；注意收到 429 后切勿死循环高频重试，否则会被限制领券或封号。',
    },
    barrel: {
      equivalent: '原生 DeepSeek-V4.1-Flash-1214 免费 125 次/天（按次扣 2 魔粒，不限单次 Token）；Pro 档 0 次',
      plank: '必须阿里云实名 + 验证邮箱 + 每天登录网页领 250 短期魔粒（24h 清零）；限单并发且禁高并发线上商用',
      overageRule: '魔粒耗尽返回 HTTP 429 拦截，0 自动扣费风险',
      upgrade: '适合个人接 Cursor / Claude Code / Cherry Studio 写代码自用；常驻后台服务建议用智谱免费款或付费 API',
    },
    compare: {
      title: '优惠额度与条件明细（以 4K 输入 + 1K 输出 / 次为折算基准）',
      columns: ['核验维度', '免费额度 / 要求', '具体规则说明'],
      rows: [
        ['Flash 档（主力轻量）', '125 次 / 天', '原生 DeepSeek-V4.1-Flash-1214（250 魔粒/天 ÷ 2 魔粒/次；另 Qwen4-35B 等 1 魔粒款可调 250 次/天）'],
        ['Pro 档（旗舰推理）', '0 次', 'DeepSeek-V4-Pro、GLM-5.4 等 22 款模型无魔搭免费通道，仅支持绑定自备付费 Key'],
        ['必须满足的领取条件', '阿里云实名 + 验邮箱 + 每日网页登录', '登录送 200 + 绑阿里云实名送 50 = 250 短期魔粒/天（24h 过期，纯后台调 API 不自动续领）'],
        ['并发与超额扣费', '限 1 并发 · 429 不扣钱', '官方声明非商业体验服务、无 SLA；新号完善资料另送一次性 150~200 长期魔粒（90 天有效）'],
      ],
    },
  },
  'bigmodel-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '当代 GLM-5.3 收费 · 旧款 30B 锁 V0 低并发',
    verdict: {
      badge: '无主力优惠 · 仅旧款30B低并发免费',
      tone: 'warn',
      headline: '当代主力 GLM-5.3-Flash（0.8/2.8 元/M）与旗舰 GLM-5.4 均收费；仅折叠栏内的上一代 30B 模型 GLM-4.7-Flash 标 0 元，且零充值锁死 V0 单线程低并发（稍快即报 1302 / 429）',
      metrics: [
        { label: 'Flash 档免费额度（当代）', value: '0 次 / 天', sub: '当代 GLM-5.3-Flash 收费 (0.8/2.8 元/M)', muted: true },
        { label: 'Pro 档免费额度（旗舰）', value: '0 次 / 天', sub: '旗舰 GLM-5.4 收费 (8/28 元/M)', muted: true },
        { label: '旧代 30B 引流免费款', value: 'V0 串行限流', sub: 'GLM-4.7-Flash (1~2 并发 · 高峰易 429)' },
      ],
      tags: [
        { label: '当代主力 GLM-5.3-Flash 收费', tone: 'strict' },
        { label: '零充值锁死 V0（1~2 并发易 1302）', tone: 'strict' },
        { label: '升 V1 需现金消费满 2,000 元', tone: 'warn' },
        { label: '调用免强制实名 · 免签到', tone: 'good' },
        { label: '只传旧款免费 ID 不扣钱', tone: 'good' },
      ],
      overage: '只要严格传旧款免费模型 ID（如 GLM-4.7-Flash）账单为 0 元，并发超限返 429（错误码 1302 / 1305）不扣钱；若误传当代主力 GLM-5.3-Flash 或 GLM-5.4 会直接按量扣费。',
    },
    barrel: {
      equivalent: '当代主力 Flash（GLM-5.3-Flash）与 Pro（GLM-5.4）免费均为 0 次；仅上一代 30B GLM-4.7-Flash 0 元串行低并发调用',
      plank: '零消费账号锁死在 V0 极低并发（现金消费满 2,000 元才升 V1），连续请求或高峰期极易触发 1302 / 1305 限流报错',
      overageRule: '旧代免费模型输入输出 0 元；误调当代 GLM-5.3 系列按量扣费',
      upgrade: '仅适合极低频单线程后台小脚本；需要当代主力代码/推理能力请看魔搭（每天 125 次原生 DeepSeek-V4.1-Flash）',
    },
    compare: {
      title: '优惠额度与条件明细（严格同代主力对齐核验）',
      columns: ['核验维度', '免费额度 / 要求', '真实条款与隐藏限制'],
      rows: [
        ['Flash 档（当代主力对齐）', '0 次（按量收费）', '对标 DeepSeek-V4.1-Flash 的当代主力 GLM-5.3-Flash（1M 上下文）收费：输入 0.8 元、输出 2.8 元 / 百万 Tokens'],
        ['Pro 档（当代旗舰对齐）', '0 次（按量收费）', '当代旗舰 GLM-5.4 / GLM-5.3 收费：输入 8 元、输出 28 元 / 百万 Tokens'],
        ['旧代 30B 免费引流款', '0 元 / Token（锁死 V0 低并发）', '仅折叠栏旧款 GLM-4.7-Flash（30B）、GLM-4.6V-Flash 免费；V0 约 1~2 并发，需现金实消满 2,000 元才可升 V1 提并发'],
        ['开通门槛与超额规则', '大陆手机号注册（免实名 · 免签到）', '并发稍微密集或遇白天高峰即返 HTTP 429（错误码 1302 速率限制 / 1305 服务过载），不扣费但需加退避队列'],
      ],
    },
  },
  'siliconflow-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '必须支付宝实名 · DeepSeek 全系收费',
    verdict: {
      badge: '无主力优惠 · 仅9B小模型与向量免费',
      tone: 'warn',
      headline: 'DeepSeek-V4.1-Flash 与 V4-Pro 均按量收费（无日常免费额度）；支付宝实名后仅 9B 小模型与 bge-m3 向量 0 元（受 50K TPM 分钟限速）',
      metrics: [
        { label: 'Flash 档免费额度', value: '0 次 / 天', sub: 'DeepSeek-V4.1-Flash 按量收费 (2/8 元/M)', muted: true },
        { label: 'Pro 档免费额度', value: '0 次 / 天', sub: 'DeepSeek-V4-Pro 按量收费 (12/24 元/M)', muted: true },
        { label: '9B 小模型 / 向量池', value: '限约 10 次 / 分钟', sub: 'GLM-Z1-9B · bge-m3（硬锁 50K TPM）' },
      ],
      tags: [
        { label: '必须大陆手机号', tone: 'warn' },
        { label: '必须支付宝个人实名', tone: 'strict' },
        { label: '主力大模型均无日常免费', tone: 'strict' },
        { label: '免费小模型锁 50K TPM', tone: 'warn' },
        { label: '免每日签到 · 429 不扣钱', tone: 'good' },
      ],
      overage: '调用标有「免费」且不带 Pro/ 前缀的小模型恒为 0 元（超 50K TPM 返 429）；调用 DeepSeek 等主力模型会直接扣减新客一次性体验金或充值余额。',
    },
    barrel: {
      equivalent: '主力 Flash / Pro 档日常免费均为 0 次；仅 9B 小模型（GLM-Z1-9B）与 bge-m3 向量 0 元（限 50,000 TPM ≈ 10 次/分钟）',
      plank: '必须支付宝个人实名认证（未实名报 403）；DeepSeek V4.1 / Qwen3.8 / GLM-5.3 等主力模型全部收费',
      overageRule: '免费小模型超频返 429 不扣费；误调非免费或 Pro/ 前缀模型直接扣余额',
      upgrade: '仅适合白嫖 RAG 向量化（bge-m3）+ 重排 + OCR；主力对话请用魔搭（每天 125 次 DeepSeek-V4.1-Flash）或付费 API',
    },
    compare: {
      title: '优惠额度与条件明细（以 4K 输入 + 1K 输出 / 次为折算基准）',
      columns: ['核验维度', '免费额度 / 要求', '具体规则说明'],
      rows: [
        ['Flash 档（主力轻量）', '0 次 / 天（无日常免费）', 'DeepSeek-V4.1-Flash 收费 2/8 元/M（单次约 0.016 元；若用 14 元新客一次性赠金约抵 875 次，用完即止）'],
        ['Pro 档（旗舰推理）', '0 次 / 天（无日常免费）', 'DeepSeek-V4-Pro 收费 12/24 元/M（单次约 0.072 元；14 元新客赠金约抵 194 次）'],
        ['0 元小模型实际吞吐上限', '限 50,000 TPM（约 10 次/分钟）', '仅限 GLM-Z1-9B-0414、Xing4.0-29B、Hunyuan-MT-7B、PaddleOCR-VL-1.5、bge-m3 向量与重排'],
        ['必须满足的领取条件', '大陆手机号 + 支付宝个人实名', '官方明确实名认证后才可调用免费模型，不支持仅邮箱或 GitHub/Google 免手机注册'],
      ],
    },
  },
  'cf-workers-ai': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L1',
    plankCell: '免绑卡跑开源 32B · 原生 V4 必须绑外币卡',
    verdict: {
      badge: '有优惠 · 原生 V4 需绑卡',
      tone: 'warn',
      headline: '每天自动送 10,000 Neurons：免绑卡可免费调开源 32B/70B 约 16~32 次/天；绑外币卡后可调原生 DeepSeek-V4.1 约 45 次/天',
      metrics: [
        { label: 'Flash 档免费额度', value: '16~32 次 / 天', sub: '免绑卡 R1-32B/70B（绑卡享原生 V4.1 45 次/天）' },
        { label: 'Pro 档免费额度', value: '0 次（免绑卡）', sub: '绑外币卡后免费算力折合 V4-Pro 11 次/天', muted: true },
      ],
      tags: [
        { label: '原生 DeepSeek V4 必须绑外币卡', tone: 'strict' },
        { label: '免绑卡可跑开源 32B / 70B', tone: 'good' },
        { label: '免每日签到 · UTC 0 点刷新', tone: 'good' },
        { label: '不绑卡用完即停 0 扣费', tone: 'good' },
      ],
      overage: '不绑卡停留在 Workers Free 版时，每日 10,000 Neurons 用完直接停服，绝不欠费；一旦绑卡升级 Workers Paid，超额按 $0.011/千 Neurons 自动计费。',
    },
    barrel: {
      equivalent: '免绑卡折算 Flash 档开源 R1-32B/70B 16~32 次/天（绑外币卡后可跑原生 DeepSeek-V4.1 45 次/天 或 V4-Pro 11 次/天）',
      plank: '@cf/deepseek-ai/deepseek-v4.1-flash-1214 与 v4-pro-0813 必须绑定付费账单方式才可调用',
      overageRule: 'Workers Free 满 10,000 Neurons/天硬停服不扣费；Paid 版超额按量扣费',
      upgrade: '与 Cloudflare Workers 同网直调极省事；仅跑免绑卡模型零账单风险',
    },
    compare: {
      title: '优惠额度与条件明细（10,000 免费 Neurons/天 · 4K入+1K出折算）',
      columns: ['核验维度', '免费额度 / 要求', '具体规则说明'],
      rows: [
        ['Flash 档（免绑卡开源）', '16 ~ 32 次 / 天', '免绑卡可调 deepseek-r1-distill-qwen-32b（16 次/天）、Llama-3.3-70B（32 次/天）或 Llama-3.1-8B（194 次/天）'],
        ['原生 DeepSeek V4.1 / V4-Pro', '免绑卡 0 次（绑卡 45 / 11 次/天）', '官方锁死 require a paid billing method；绑外币卡后同样共享每日 1 万免费 Neurons'],
        ['必须满足的领取条件', '邮箱注册免签到（原生 V4 需外币卡）', '每日 00:00 UTC 自动刷新额度；注意本地 wrangler dev 调试也会消耗同一份 Neurons'],
        ['超额与扣费边界', '免费版硬封顶停服（0 欠费）', '升级 Workers Paid（$5/月起）后若不设限流，超出 1 万 Neurons/天会按量扣款'],
      ],
    },
  },
  'openrouter-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '零充值限 50 次/天 · 需开训练隐私开关',
    verdict: {
      badge: '小额优惠 · 共享免费池',
      tone: 'warn',
      headline: '零充值账号每天可免费调 50 次 :free 池同档模型（含 GLM-5.3:free 等 18 款）；历史充满 $10 可解锁至 1,000 次/天',
      metrics: [
        { label: 'Flash 档免费额度', value: '50 次 / 天', sub: '同档 GLM-5.3:free 等（充 $10 升 1,000 次）' },
        { label: 'Pro 档免费额度', value: '0 次', sub: '无稳定免费旗舰 Pro 通道', muted: true },
      ],
      tags: [
        { label: '零充值全站限 50 次/天', tone: 'warn' },
        { label: '模型名必须带 :free 后缀', tone: 'strict' },
        { label: '需开启允许数据训练开关', tone: 'strict' },
        { label: '免绑卡 · 零余额不欠费', tone: 'good' },
      ],
      overage: '账户零余额且只传 :free 模型时，超限仅返 HTTP 429/402 绝不欠费；若账户充过钱，切勿配付费 Fallback 或开启 Web Search 插件。',
    },
    barrel: {
      equivalent: '同档 :free 免费池（GLM-5.3:free、Nemotron-3-Ultra:free 等 18 款）零充值共享 50 次/天；Pro 档 0 次',
      plank: '未购 Credits 每日仅 50 次且限 20 RPM，需开启允许训练隐私开关，高峰期易排队 429',
      overageRule: '零余额只调 :free 模型绝不欠费；混配付费 Fallback 会自动扣余额',
      upgrade: '适合多模型横向对比联调；一次性购满 10 Credits 可将 :free 上限升至 1,000 次/天',
    },
    compare: {
      title: '优惠额度与条件明细（同档能力等价折算）',
      columns: ['核验维度', '免费额度 / 要求', '具体规则说明'],
      rows: [
        ['Flash 档（:free 免费池）', '50 次 / 天（充 $10 享 1,000 次/天）', '当前开放 18 款 :free 模型（z-ai/glm-5.3:free、nemotron-3-ultra:free、gemma-4-31b:free 等，无免费 DeepSeek）'],
        ['Pro 档（旗舰推理）', '0 次', '旗舰付费模型不带 :free 后缀，零余额调用直接返 402 Insufficient credits'],
        ['必须满足的领取条件', '邮箱注册免绑卡 + 开启隐私训练开关', '需在 Settings → Privacy 允许免费供应商记录请求/用于训练，否则部分 :free 路由报错'],
        ['并发与防扣费红线', '限 20 RPM · 禁混配付费兜底', '有余额账号严禁在 models 数组附带非 :free 模型或挂 Web Search 插件'],
      ],
    },
  },
  'groq-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L1',
    plankCell: '必须海外网络 · 免绑卡 · 限 10 RPM',
    verdict: {
      badge: '有优惠 · 每日自动刷新',
      tone: 'good',
      headline: '每天自动免费调用 40~100 次同档开源 Qwen3.8-27B / GPT-OSS-120B 极速推理，免绑卡、免每日签到',
      metrics: [
        { label: 'Flash 档免费额度', value: '40~100 次 / 天', sub: '同档开源 Qwen3.8-27B · GPT-OSS-120B' },
        { label: 'Pro 档免费额度', value: '0 次', sub: '未托管 Pro 级超大旗舰模型', muted: true },
      ],
      tags: [
        { label: '必须海外网络', tone: 'strict' },
        { label: '免绑卡 · 邮箱注册', tone: 'good' },
        { label: '免每日签到', tone: 'good' },
        { label: '单模型限 10 RPM / 8K TPM', tone: 'warn' },
        { label: '超额 429 停用不扣钱', tone: 'good' },
      ],
      overage: 'Free Plan 全程无需绑定信用卡，触发 RPM 或每日 Token 上限直接返回 HTTP 429，0 自动扣费风险。',
    },
    barrel: {
      equivalent: '同档开源 Qwen3.8-27B 与 GPT-OSS-120B 每日免费 40~100 次极速推理；Pro 档 0 次',
      plank: '必须海外网络环境；单模型每分钟限 10 RPM 与 8,000 TPM（长上下文单次易撞分钟墙）',
      overageRule: '免绑卡 Free Plan 超限返 HTTP 429，零扣费风险',
      upgrade: '延迟极低，非常适合海外部署的实时短对话与语音助手小工具',
    },
    compare: {
      title: '优惠额度与条件明细（以 4K 输入 + 1K 输出 / 次为折算基准）',
      columns: ['核验维度', '免费额度 / 要求', '具体规则说明'],
      rows: [
        ['Flash 档（主力开源）', '40 ~ 100 次 / 天 / 模型', 'qwen/qwen3.8-27b、openai/gpt-oss-120b 各享 100 RPD 与 200K TPD（满载 5K/次约 40 次，短请求最高 100 次）'],
        ['Pro 档（旗舰推理）', '0 次', '当前未托管 DeepSeek V4 Pro 级超大旗舰模型'],
        ['必须满足的领取条件', '邮箱注册免绑卡 + 海外网络环境', '无需每日签到，每日自动滚动刷新；国内服务器直连受阻需海外部署或网关转发'],
        ['分钟限速与超额规则', '限 10 RPM / 8,000 TPM · 429 不扣钱', '单次输入+输出勿超 8,000 Tokens（缓存命中 Tokens 不计入速率限制）'],
      ],
    },
  },
  'google-ai-studio': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '必须海外网络 · 免费档输入用于训练',
    verdict: {
      badge: '有优惠 · 地区与隐私受限',
      tone: 'warn',
      headline: '开放当代同档 Gemini 3.8 Flash / Hydrogen 免费调用（官方取消公开固定日配额，按项目动态限 RPD 并于太平洋午夜重置），但封禁大陆/香港 IP 且输入内容会被 Google 用于训练',
      metrics: [
        { label: 'Flash 档免费额度', value: '按项目动态日限额', sub: '当代 Gemini 3.8 Flash（控制台查实配 RPD）' },
        { label: 'Pro 档免费额度', value: '0 次', sub: '旗舰 Gemini Carbon / Neon 免费档禁用', muted: true },
      ],
      tags: [
        { label: '必须海外网络（禁大陆/香港 IP）', tone: 'strict' },
        { label: '免费档输入内容用于 Google 训练', tone: 'strict' },
        { label: '官方不承诺固定 RPD（动态浮动）', tone: 'warn' },
        { label: '免绑卡 · 不绑结算号永不扣钱', tone: 'good' },
      ],
      overage: '只要项目未关联 Google Cloud Billing 计费账户就绝不产生费用，超出项目动态 RPD/RPM 返回 429（太平洋时间午夜重置）；切勿传入真实用户隐私数据。',
    },
    barrel: {
      equivalent: 'Flash 档（当代 Gemini 3.8 Flash / Hydrogen）按项目动态限 RPD/RPM（午夜重置）；Pro 档（Carbon / Neon）0 次',
      plank: '不支持中国大陆与香港 IP；Free Tier 条款明确输入与输出内容会被 Google 用于改进产品与训练',
      overageRule: '不绑 Cloud Billing 永不扣费，超限返 429 RESOURCE_EXHAUSTED',
      upgrade: '仅限海外非敏感数据自用/原型验证；正式面向用户的产品必须升级 Paid Tier 1 关闭数据训练',
    },
    compare: {
      title: '优惠额度与条件明细（严格同代主力对齐核验）',
      columns: ['核验维度', '免费额度 / 要求', '具体规则说明'],
      rows: [
        ['Flash 档（当代主力）', '按项目动态限 RPD / RPM', '开放当代 gemini-3.8-flash、gemini-4-hydrogen；官方文档明确取消固定保底数（Specified rate limits are not guaranteed），需在控制台 Rate Limit 页查看项目实配额'],
        ['Pro 档（当代旗舰）', '0 次', '官方文档明确旗舰 Gemini Carbon 与 Gemini Neon 不在 Free Tier 开放（且禁用 Google Search 联网插件）'],
        ['必须满足的地区与隐私条件', '支持地区海外 IP + 接受数据用于训练', '中国大陆与香港 IP 均不可用；Free Tier 明确 Content used to improve our products'],
        ['超额与扣费边界', '不绑 Cloud Billing 恒为 0 元', '超出项目动态 RPM / TPM / RPD 返回 HTTP 429，太平洋时间午夜重置，无意外账单风险'],
      ],
    },
  },
};

export function profileForResource(r: Resource): VerifiedTaxonomyProfile {
  const exact = RESOURCE_PROFILES[r.id];
  if (exact) return exact;
  if (r.id.startsWith('ali-ocr-')) {
    return {
      group: 'ai',
      sub: '其他 AI 能力',
      level: 'L0',
      plankCell: '实名 · 日均仅6次 · 单接口独立计',
      barrel: {
        equivalent: `200 次/月 ≈ 每天仅约 6 次「${r.use}」识别，仅够接口联调或低频自用脚本`,
        plank: '配额仅指该单项接口，日均 6 次无法承载公网多用户业务',
        overageRule: '超出 200 次/月后按量计费或抵扣资源包，未用完当月作废',
        upgrade: '仅限开发验证；正式商业接入需按调用量预估购买对应专项 OCR 资源包',
      },
      compare: ALI_OCR_COMPARE(`${r.name}（${r.use}接口）`),
    };
  }
  const group: Group = r.group === 'host' ? 'compute' : r.group === 'saas' ? 'ops' : 'ai';
  const sub: SubDimension = group === 'compute' ? '前端与边缘托管' : group === 'ops' ? '报错与运维告警' : '其他 AI 能力';
  return {
    group,
    sub,
    level: 'L1',
    plankCell: `${r.need} · ${r.limit}`,
    barrel: {
      equivalent: `${r.amount} ${r.unit}（${r.region}）`,
      plank: `${r.limit}；开通条件：${r.need}`,
      overageRule: r.warning,
      upgrade: '请对照官方文档核对并发配额与超额计费方式后再用于生产环境',
    },
    compare: {
      title: '官方免费档条款核验摘要',
      columns: ['核验项', '当前免费档条款'],
      rows: [
        ['免费额度与周期', `${r.amount} ${r.unit}（${r.cycle}）`],
        ['使用限制与地域', `${r.limit} · ${r.region}`],
        ['开通门槛与超额规则', `${r.need} · ${r.warning}`],
      ],
    },
  };
}

export function profileForDeal(o: Deal): VerifiedTaxonomyProfile | null {
  const text = `${o.title} ${o.category} ${o.benefit} ${o.terms}`;
  if (/JetBrains/i.test(o.title)) {
    return {
      group: 'ops',
      sub: '代码与 CI 构建',
      level: 'L0',
      plankCell: '需高校在读核验 · 条款严禁商用',
      barrel: {
        equivalent: '在读期间免费使用 IntelliJ IDEA Ultimate、PyCharm Pro、WebStorm 等全套旗舰 IDE',
        plank: '教育授权条款明令禁止用于任何商业变现项目或公司研发工作（木桶商用因子锁死 L0）',
        overageRule: '每年需重新验证在读学生身份续期；毕业后不再免费，可享毕业续订折扣',
        upgrade: '开发商业化独立产品请改用免费的 VS Code，或购买 JetBrains 个人商业订阅',
      },
      compare: {
        title: 'JetBrains 教育授权与个人商业订阅官方边界对比',
        columns: ['官方对比维度', '学生/教师教育授权', '个人商业付费订阅'],
        rows: [
          ['订阅费用', '0 元（需每年核验在读学籍/教育邮箱）', '按年或按月付费（连续订阅享逐年折扣）'],
          ['可用工具范围', 'All Products Pack 全套旗舰 IDE', '按单款 IDE 或 All Products Pack 选购'],
          ['商业开发许可（核心红线）', '仅限学习与教学，严禁开发商业项目', '合法支持个人商业产品研发与商业交付'],
        ],
      },
    };
  }
  if (/Azure/i.test(o.title)) {
    return {
      group: 'compute',
      sub: '独立云服务器 ECS',
      level: 'L2',
      plankCell: '高校邮箱免绑卡 · 12个月 · 用完停用',
      barrel: {
        equivalent: '100 美元通用云额度（12 个月有效），足够开启轻量 Linux 虚拟机、托管数据库与后端实验',
        plank: '仅限全日制高校在读学生验证；100 美元烧完或满 12 个月后订阅自动停用',
        overageRule: '无需绑定信用卡，额度耗尽后服务暂停，绝不自动产生欠费账单',
        upgrade: '适合学生创业者 0 成本部署常驻后端 MVP；正式商业化后需主动升级为即用即付订阅',
      },
      compare: {
        title: 'Microsoft Azure 学生版与标准即用即付订阅对比',
        columns: ['官方对比维度', 'Azure 学生版 (For Students)', '标准即用即付 (Pay-As-You-Go)'],
        rows: [
          ['赠送云服务额度', '100 美元（激活后 12 个月有效）+ 指定免费服务', '无学生赠金，按实际消耗计费'],
          ['申请资格与绑卡要求', '年满 18 岁全日制高校邮箱验证，无需信用卡', '需绑定信用卡或有效支付方式'],
          ['额度用尽后状态', '订阅自动停用，零意外欠费风险', '持续按量扣费运行（不自动中断服务）'],
        ],
      },
    };
  }
  // Exclude pure consumer/shopping/travel/hardware coupons from the indie developer board
  if (/餐饮|洗车|景区|门票|文旅|牛奶|奶粉|超市|信用卡.*返现|冰上券|满\d+减/.test(text)) {
    return null;
  }
  return {
    group: 'ops',
    sub: '代码与 CI 构建',
    level: 'L1',
    plankCell: o.eligibility.replace(/^中国大陆\s*·\s*/, ''),
    barrel: {
      equivalent: o.benefit,
      plank: o.terms,
      overageRule: o.research?.caution || '请在领取前核对活动截止日期与续费规则',
      upgrade: o.research?.alternative || '商业生产环境请评估长期续费成本',
    },
    compare: {
      title: '活动权益与适用限制核对表',
      columns: ['核对维度', '官方活动条款'],
      rows: [
        ['权益内容', o.benefit],
        ['申请资格', o.eligibility],
        ['使用条款与提示', o.terms],
      ],
    },
  };
}

const CONSUMER_DEAL_USES = new Set([
  '支付优惠', '消费优惠', '商品比价', '出行优惠', '活动优惠', '应用限免', '应用优惠', '软件折扣',
]);

export function isBuilderCandidate(c: Pick<Candidate, 'group' | 'use' | 'source' | 'name'>): boolean {
  if (c.group === 'api' || c.group === 'host' || c.group === 'saas') return true;
  if (c.source === 'pack' || c.group === 'edu') return true;
  if (CONSUMER_DEAL_USES.has(c.use)) return false;
  return false;
}

export function classifyCandidateDemand(
  c: Pick<Candidate, 'group' | 'name' | 'domain' | 'use' | 'summary'>
): { group: Group; sub: SubDimension } {
  const use = c.use.trim();
  const text = `${c.name} ${c.domain} ${use} ${c.summary || ''}`;
  const head = `${c.name} ${c.domain} ${use}`;

  // 4.1 Supabase & all-in-one BaaS (strictly true BaaS platforms, never generic automation tools)
  if (/\bsupabase\b|\bappwrite\b|\bfirebase\b|\bpocketbase\b|\bconvex\b|\bnhost\b|\bmemfire\b|back4app|backendless|leancloud|\bparaio\b|\bparse\b/i.test(text)) {
    return { group: 'storage', sub: 'Supabase / BaaS' };
  }

  // Monitoring, status APIs & cloud ops assistants must not leak into LLM API when summary mentions OpenAI/AI
  if (
    use === '监控告警' || use === '网站监控' || use === '前端监控' || use === '日志分析' || use === '短信告警' || use === '运维智能体' ||
    /\bsentry\b|datadog|new relic|grafana|uptimerobot|cloudwatch|pagerduty|openagent|prismix/i.test(head)
  ) {
    return { group: 'ops', sub: '报错与运维告警' };
  }

  // Financial/vertical data APIs (e.g. AlphaAI financial news API) belong in vertical data, not LLM API
  if (/financial news api|per-ticker/i.test(text)) {
    return { group: 'data', sub: '垂直基础数据' };
  }

  // 1. AI 模型能力 (4 sub-dimensions)
  if (use === '文本翻译' || /翻译|\btranslate\b|\bdeepl\b/i.test(text)) {
    return { group: 'ai', sub: '机器翻译' };
  }
  if (use === '语音识别' || /\bwhisper\b|\bspeech\b|\bvoice\b|\btts\b|\basr\b|\belevenlabs\b|\bdeepgram\b|\bassemblyai\b/i.test(head)) {
    return { group: 'ai', sub: '语音识别与合成' };
  }
  if (/azure cognitive services|huggingface|hugging face/i.test(head)) {
    return { group: 'ai', sub: '其他 AI 能力' };
  }
  if (/\bcomposio\b|appaigateway|app ai gateway|\bcopilot\b/i.test(head)) {
    return { group: 'ops', sub: '代码与 CI 构建' };
  }
  if (
    use === '模型推理' ||
    /modelscope|魔搭|智谱|bigmodel|siliconflow|硅基流动|workers ai|openrouter|openai|anthropic|gemini|ai studio|\bcohere\b|\bmistral\b|\bgroq\b/i.test(head)
  ) {
    return { group: 'ai', sub: 'LLM API' };
  }
  if (
    use === '文字识别' || use === '印刷体识别' || use === '文档解析' || use === '人像动漫化' || use === '图像视频' || use === '模型服务' ||
    (use === '文档处理' && c.group === 'api') ||
    /\bocr\b|embedding|rerank/i.test(text)
  ) {
    return { group: 'ai', sub: '其他 AI 能力' };
  }

  // 2. 抓取与搜索 (3 sub-dimensions)
  if (use === '联网搜索' || /tavily|serper|\bexa\b|algolia|cognitive search|typesense|meilisearch/i.test(text)) {
    return { group: 'data', sub: 'AI 联网搜索' };
  }
  if (use === '网页检索' || /firecrawl|apify|scraping|scraper|\bcrawl\b|\bzyte\b|scrapinghub|browserless|microlink|browse ai|\bjina\b/i.test(text)) {
    return { group: 'data', sub: '网页抓取' };
  }
  if (
    use === '天气数据' || use === '天气预报' || use === '地图定位' || use === '地图服务' ||
    use === '汇率数据' || use === 'IP 查询' || use === '数据接口' || use === '图片检索' ||
    use === '空气质量' || use === '科学数据' || use === '图书数据' || use === '代码数据'
  ) {
    return { group: 'data', sub: '垂直基础数据' };
  }

  // 3. 托管与服务器 (4 sub-dimensions)
  if (
    (use === '静态托管' || use === '网站托管' || use === '网络服务' || use === '域名服务' ||
     /\bvercel\b|\bnetlify\b|cloudflare pages|esa pages|edgeone pages|4everland|cloudfront|namecheap|\.tech\b|name\.com/i.test(text)) &&
    !/\bkoyeb\b/i.test(text)
  ) {
    return { group: 'compute', sub: '前端与边缘托管' };
  }
  if (
    (use === '函数计算' || /cloudflare workers|\blambda\b|azure functions|cloud functions|functiongraph/i.test(text)) &&
    !/tinybird/i.test(text)
  ) {
    return { group: 'compute', sub: 'Serverless 函数' };
  }
  if (
    use === '应用托管' || use === '容器托管' ||
    /\brender\b|\bkoyeb\b|\bheroku\b|fly\.io|\brailway\b|cloud run|kubernetes|app engine|app service/i.test(text)
  ) {
    return { group: 'compute', sub: '常驻容器 PaaS' };
  }
  if (
    use === '云主机' || use === '云平台' ||
    (use === '云服务' && !/codespaces/i.test(text)) ||
    /oracle cloud|\bec2\b|\becs\b|\bvps\b|digitalocean|linode|vultr|hetzner|upstash box/i.test(text)
  ) {
    return { group: 'compute', sub: '独立云服务器 ECS' };
  }

  // 4. Supabase、数据库与存储 (4 sub-dimensions)
  if (
    use === '云存储' || use === '图片处理' ||
    /cloudflare r2|backblaze|\bs3\b|azure storage|cloud storage|数据万象|cloudinary|imagekit|uploadcare/i.test(text)
  ) {
    return { group: 'storage', sub: '对象存储与图床' };
  }
  if (/\bupstash\b|\bredis\b|memcached|\bsqs\b|rabbitmq|\bkafka\b|\bpusher\b|\bpubnub\b|getstream|simperium/i.test(text)) {
    return { group: 'storage', sub: 'Redis / KV 缓存' };
  }
  if (
    use === '数据库' ||
    /\bneon\b|planetscale|mongodb|dynamodb|cosmos db|cockroach|turso|\bd1\b|tidb|airtable|tinybird|firestore/i.test(text)
  ) {
    return { group: 'storage', sub: '云数据库' };
  }

  // 5. 短信·邮件·登录 (3 sub-dimensions)
  if (
    /\bsms\b|短信|twilio|vonage|nexmo|plivo|textbelt|sinch|infobip|telnyx|messagebird/i.test(text) &&
    use !== '监控告警' && use !== '短信告警'
  ) {
    return { group: 'reach', sub: '手机短信验证码' };
  }
  if (
    use === '邮件服务' || use === '邮件发送' || use === '消息服务' ||
    /\bresend\b|\bbrevo\b|mailjet|mailtrap|sendgrid|postmark|mailgun|aws ses|onesignal/i.test(text)
  ) {
    return { group: 'reach', sub: '邮件发送' };
  }
  if (
    use === '身份管理' ||
    /\bclerk\b|\bauth0\b|\bokta\b|active directory|\blogto\b|workos|stytch|kinde|1password|\bvault\b/i.test(text)
  ) {
    return { group: 'reach', sub: '用户登录 Auth' };
  }

  // 6. 监控与构建 (3 sub-dimensions)
  if (
    use === '监控告警' || use === '网站监控' || use === '前端监控' || use === '日志分析' || use === '短信告警' ||
    /\bsentry\b|datadog|new relic|grafana|uptimerobot|cloudwatch|pagerduty/i.test(text)
  ) {
    return { group: 'ops', sub: '报错与运维告警' };
  }
  if (use === '数据分析' || /posthog|mixpanel|amplitude|plausible|umami|clarity|aptabase/i.test(text)) {
    return { group: 'ops', sub: '流量与行为分析' };
  }
  return { group: 'ops', sub: '代码与 CI 构建' };
}
