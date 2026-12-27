// Site-wide brand copy. Change names here, not in individual pages.
export const SITE_NAME = '向上研究所';
export const HOME_TAB_TITLE = `${SITE_NAME} · AmazingIndex`;
export const SITE_SLOGAN = '独立个体与开发者的价值交付方法';
export const SITE_INTRO = '每周精选 AI 与独立产品情报、一手核验营收案例、大陆可领算力福利与可复用的实战拆解。';
export const SITE_DESCRIPTION = SITE_INTRO;

// The weekly intelligence column keeps AmazingIndex as its edition identifier.
export const DAILY_NAME = 'AmazingIndex';
export const DAILY_TAGLINE = '每周情报';

export const SITE_URL = 'https://www.amazingindex.com';

/** Title suffix for site-level pages (about, legal, community, subjects). */
export function siteTitle(page: string): string {
  return `${page} | ${SITE_NAME}`;
}

export type SectionId = 'daily' | 'deals' | 'feed' | 'startups' | 'people' | 'blog' | 'lab' | 'meet' | 'dream' | 'race' | 'dark-room' | 'white-noise';

/**
 * One section of the site. The tab bar and the About page share this list.
 */
export interface Shelf {
  id: SectionId;
  /** Where the shelf list links to. */
  href: string;
  name: string;
  desc: string;
  /** The tab bar's label and link. */
  tab: string;
  tabHref: string;
  /** Small "beta" mark after the tab label. */
  beta?: boolean;
  labGroup?: '游戏' | '放松' | '社区';
  /** Shown only when the community (login) service is enabled. */
  needsCommunity?: boolean;
  /** Taken out of navigation and shelf lists; its pages still work by direct URL. */
  hidden?: boolean;
  /** Paths whose tab this is: exact for '/', otherwise the path and everything under it. */
  paths: string[];
}

/** Sections in navigation and About page order. */
export const SHELVES: Shelf[] = [
  {
    id: 'daily', href: '/', name: '每周情报', desc: '每周筛出值得独立个体与独立开发者行动的 AI 进展、产品信号与方法动态',
    tab: '每周情报', tabHref: '/', paths: ['/', '/article'],
  },
  {
    id: 'startups', href: '/startups', name: '项目', desc: '核对一手财务披露（Stripe / TrustMRR / 公开财报），拆解独立项目的定价模型与价值交付路径',
    tab: '项目', tabHref: '/startups', paths: ['/startups'],
  },
  {
    id: 'deals', href: '/deals', name: '福利', desc: '经官方条款逐字核验的中国大陆可用免费大模型 API、云主机与开发工具额度',
    tab: '福利', tabHref: '/deals', paths: ['/deals'],
  },
  {
    id: 'people', href: '/people', name: '人物', desc: '跨网交叉核验的独立个体与构建者档案，看一个人如何靠产品与方法跑通价值闭环',
    tab: '人物', tabHref: '/people', paths: ['/people'],
  },
  {
    id: 'blog', href: '/blog', name: '博客', desc: '独立个体与独立开发者的价值交付方法、AI 推理架构与 Agent 工程实战拆解',
    tab: '博客', tabHref: '/blog', paths: ['/blog'],
  },
  {
    id: 'lab', href: '/lab', name: '实验室', desc: '互动实验、独立开发者小工具 Demo、白噪音与社区广场，欢迎提交你的 Demo 一起展示',
    tab: '实验室', tabHref: '/lab', paths: ['/lab'],
  },
  {
    id: 'feed', href: '/feed', name: '动态', desc: '创作者最近 24 小时的学习心得、产品进展与运动日常',
    tab: '动态', tabHref: '/feed', hidden: true, paths: ['/feed'],
  },
  {
    id: 'dream', labGroup: '游戏', href: '/dream', name: '梦想人生', desc: '在西湖边散步，换颗星球去北海道滑雪',
    tab: '梦想人生', tabHref: '/dream', beta: true, paths: ['/dream'],
  },
  {
    id: 'race', labGroup: '游戏', href: '/race', name: '西湖飞车', desc: '和好友绕西湖竞速，挑战杨公堤六连跳',
    tab: '西湖飞车', tabHref: '/race', paths: ['/race'],
  },
  {
    id: 'dark-room', labGroup: '游戏', href: '/dark-room', name: '小黑屋', desc: '从一间寒冷的小黑屋开始，生火、建造、探索',
    tab: '小黑屋', tabHref: '/dark-room', paths: ['/dark-room'],
  },
  {
    id: 'white-noise', labGroup: '放松', href: '/white-noise', name: '白噪音', desc: '听帐篷外的雨声，或壁炉里柴火的噼啪声',
    tab: '白噪音', tabHref: '/white-noise', paths: ['/white-noise'],
  },
  {
    id: 'meet', labGroup: '社区', href: '/meet', name: '社区广场', desc: '认真介绍自己，认识同频的人',
    tab: '社区广场', tabHref: '/meet', needsCommunity: true, paths: ['/meet'],
  },
];

/** The sections a visitor can see: hidden ones never, community-only ones need the community service. */
export function visibleShelves(communityEnabled: boolean): Shelf[] {
  return SHELVES.filter((shelf) => !shelf.hidden && (!shelf.needsCommunity || communityEnabled));
}

export function labGroups(shelves: Shelf[]) {
  return (['游戏', '放松', '社区'] as const)
    .map(label => ({ label, items: shelves.filter(s => s.labGroup === label) }))
    .filter(group => group.items.length > 0);
}

const underPath = (pathname: string, base: string) =>
  base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`);

/** The section a path belongs to, for the active tab; null for about, legal and other site pages. */
export function sectionForPath(pathname: string): SectionId | null {
  return SHELVES.find((shelf) => shelf.paths.some((base) => underPath(pathname, base)))?.id ?? null;
}
