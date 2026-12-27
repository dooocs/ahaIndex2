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

export interface VerifiedTaxonomyProfile {
  group: Group;
  sub: SubDimension;
  level: Exclude<CapacityLevel, 'pending'>;
  plankCell: string;
  conditions?: readonly string[];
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
    conditions: ['阿里云实名', '验证个人邮箱', '每天登录首页', '额度 24h 清零'],
    barrel: {
      equivalent: '原生 DeepSeek-V4.1-Flash-1214 免费 125 次/天（按次扣 2 魔粒，不限单次 Token）；Pro 档 0 次',
      plank: '必须阿里云实名 + 验证邮箱 + 每天登录首页领 250 短期魔粒（24h 清零）；限 1 并发',
      overageRule: '魔粒耗尽返回 HTTP 429 拦截，0 自动扣费风险',
      upgrade: '适合个人接 Cursor / Claude Code 写代码自用',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · DeepSeek-V4.1-Flash-1214', '125 次/天（不限单次 Token）', '284B（激活 13B）', '1 并发'],
        ['Pro · DeepSeek-V4-Pro', '0 次（仅支持自带 Key）', '1.6T（激活 49B）', '—'],
        ['其他 · Qwen4-35B / Ring-2.6-1T 等', '250 次/天', '35B ~ 1T MoE', '1 并发'],
      ],
    },
  },
  'bigmodel-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '当代 GLM-5.3 收费 · 旧款 30B 锁 V0 低并发',
    conditions: ['大陆手机号注册', '免实名 · 免签到', '仅旧款 4.7 免费', '提并发需消满 2000 元'],
    barrel: {
      equivalent: '当代主力 GLM-5.3-Flash 与旗舰 GLM-5.4 免费均为 0 次；仅旧代 30B GLM-4.7-Flash 0 元串行调用',
      plank: '零充值锁死 V0（约 1~2 并发），稍快即触发 1302 / 429',
      overageRule: '只传旧款免费模型 ID 账单为 0 元；误传 GLM-5.3 / 5.4 按量扣费',
      upgrade: '仅适合极低频串行脚本',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · GLM-5.3-Flash', '0 次（0.8 / 2.8 元/M）', '320B（激活 18B）', '—'],
        ['Pro · GLM-5.4', '0 次（8 / 28 元/M）', '2~3T Loop 旗舰', '—'],
        ['旧款 · GLM-4.7-Flash', '0 元 / Token', '30B（200K）', 'V0 约 1~2 并发'],
      ],
    },
  },
  'siliconflow-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '必须支付宝实名 · DeepSeek 全系收费',
    conditions: ['大陆手机号注册', '支付宝个人实名', '仅 ≤29B 小模型免费'],
    barrel: {
      equivalent: 'DeepSeek Flash / Pro 日常免费均为 0 次；仅 9B 小模型与 bge-m3 向量 0 元（限 50K TPM）',
      plank: '必须支付宝个人实名；主力大模型全部收费',
      overageRule: '免费小模型超频返 429 不扣费',
      upgrade: '适合白嫖 bge-m3 向量与 OCR',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · DeepSeek-V4.1-Flash', '0 次/天（2 / 8 元/M）', '284B（激活 13B）', '—'],
        ['Pro · DeepSeek-V4-Pro', '0 次/天（12 / 24 元/M）', '1.6T（激活 49B）', '—'],
        ['小模型 · GLM-Z1-9B / bge-m3', '0 元 / Token', '9B / 向量', '50K TPM（≈10次/分）'],
      ],
    },
  },
  'cf-workers-ai': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L1',
    plankCell: '免绑卡跑开源 32B · 原生 V4 必须绑外币卡',
    conditions: ['邮箱注册免绑卡', 'V4 系列需绑外币卡', '每日 1 万 Neurons'],
    barrel: {
      equivalent: '免绑卡可调 R1-32B / Llama-70B 约 16~32 次/天；绑外币卡后可调原生 DeepSeek-V4.1 约 45 次/天',
      plank: '原生 DeepSeek-V4.1 / V4-Pro 必须绑定外币卡才解锁',
      overageRule: 'Workers Free 满 10,000 Neurons/天直接停服不扣费',
      upgrade: 'Workers 同网直调零账单风险',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · DeepSeek-V4.1-Flash', '免绑卡 0 次 · 绑卡 45 次/天', '284B（激活 13B）', '边缘共享限频'],
        ['Pro · DeepSeek-V4-Pro-0813', '免绑卡 0 次 · 绑卡 11 次/天', '1.6T（激活 49B）', '边缘共享限频'],
        ['开源 · R1-Qwen-32B / Llama-70B', '免绑卡 16 ~ 32 次/天', '32B / 70B', '边缘共享限频'],
      ],
    },
  },
  'openrouter-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '零充值限 50 次/天 · 需开训练隐私开关',
    conditions: ['邮箱注册免绑卡', '开启允许训练开关', '模型名必带 :free'],
    barrel: {
      equivalent: '同档 :free 池（GLM-5.3:free 等 18 款）零充值共享 50 次/天；Pro 档 0 次',
      plank: '未充值限 50 次/天与 20 RPM，需开启允许训练隐私开关',
      overageRule: '零余额只调 :free 模型超限返 429 不欠费',
      upgrade: '充满 $10 可升至 1,000 次/天',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · GLM-5.3:free 等 18 款', '50 次/天（充 $10 升 1000 次）', '320B（激活 18B）', '20 RPM'],
        ['Flash · Nemotron-3-Ultra:free', '共享 50 次/天', '550B（激活 55B）', '20 RPM'],
        ['Pro · DeepSeek-V4-Pro', '0 次（无 :free 通道）', '1.6T（激活 49B）', '—'],
      ],
    },
  },
  'groq-llm': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L1',
    plankCell: '必须海外网络 · 免绑卡 · 限 10 RPM',
    conditions: ['邮箱注册免绑卡', '海外网络环境', '免每日签到'],
    barrel: {
      equivalent: 'Qwen3.8-27B 与 GPT-OSS-120B 每日免费 40~100 次（100 RPD / 200K TPD）；Pro 档 0 次',
      plank: '必须海外网络环境；单模型限 10 RPM / 8,000 TPM',
      overageRule: 'Free Plan 免绑卡，超限返 429 零扣费',
      upgrade: '适合海外部署的低延迟短对话工具',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · Qwen3.8-27B', '100 次/天 · 200K Tokens/天', '27B', '10 RPM / 8K TPM'],
        ['Flash · GPT-OSS-120B', '100 次/天 · 200K Tokens/天', '120B MoE', '10 RPM / 8K TPM'],
        ['Pro · 超大旗舰模型', '0 次（未上架）', '—', '—'],
      ],
    },
  },
  'google-ai-studio': {
    group: 'ai',
    sub: 'LLM API',
    level: 'L0',
    plankCell: '必须海外网络 · 免费档输入用于训练',
    conditions: ['海外 IP（禁大陆/香港）', '输入内容用于训练', '免绑卡 · 免签到'],
    barrel: {
      equivalent: 'Gemini 3.8 Flash 按项目动态限 RPD（0 元/Token，午夜重置）；Pro 档 Carbon/Neon 0 次',
      plank: '封禁大陆及香港 IP；免费档输入输出内容用于 Google 产品训练',
      overageRule: '不绑 Cloud Billing 永不扣费，超限返 429',
      upgrade: '正式产品需升 Paid Tier 1 关闭数据训练',
    },
    compare: {
      title: 'LLM API 模型额度与并发规格',
      columns: ['最新模型', '免费额度（次数 / Token）', '模型大小', '并发度'],
      rows: [
        ['Flash · Gemini 3.8 Flash', '动态 RPD/天 · 0 元/Token', '闭源多模态（1M）', '按项目动态 RPM'],
        ['Pro · Gemini Carbon / Neon', '0 次（免费档禁用）', '闭源旗舰（1M）', '—'],
        ['开源 · Gemma 4', '动态 RPD/天 · 0 元/Token', '31B', '按项目动态 RPM'],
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
