// Site-wide brand copy. Change names here, not in individual pages.
export const SITE_NAME = '向上研究所';
export const HOME_TAB_TITLE = `${SITE_NAME} · 天天向上`;
export const SITE_SLOGAN = '成为有价值的独立个体';
export const SITE_INTRO = '面向独立个体的 AI 情报、创业案例与工具福利站。';
export const SITE_DESCRIPTION = SITE_INTRO;

// The daily AI briefing keeps its original name as a column of the site.
export const DAILY_NAME = 'AmazingIndex';
export const DAILY_TAGLINE = '每日 AI 精选';

export const SITE_URL = 'https://www.amazingindex.com';

/** Title suffix for site-level pages (about, legal, community, subjects). */
export function siteTitle(page: string): string {
  return `${page} | ${SITE_NAME}`;
}

export type SectionId = 'home' | 'daily' | 'deals' | 'feed' | 'startups' | 'people' | 'blog' | 'lab' | 'meet' | 'dream' | 'race' | 'dark-room' | 'white-noise';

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
  labGroup?: '游戏' | '放松';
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
    id: 'home', href: '/', name: '首页', desc: '精选独立产品真实营收披露、可复用获客打法与大陆可领算力补给',
    tab: '首页', tabHref: '/', paths: ['/'],
  },
  {
    id: 'startups', href: '/startups', name: '创业', desc: '看创业者如何找到付费客户，核对产品的收入记录和增长历程',
    tab: '创业', tabHref: '/startups', paths: ['/startups'],
  },
  {
    id: 'deals', href: '/deals', name: '福利', desc: '查看中国大陆用户可以领取的优惠、适用人群和领取条件',
    tab: '福利', tabHref: '/deals', paths: ['/deals'],
  },
  {
    id: 'people', href: '/people', name: '人物', desc: '看看独立开发者、创作者和转行者，怎样迈出下一步',
    tab: '人物', tabHref: '/people', paths: ['/people'],
  },
  {
    id: 'blog', href: '/blog', name: '博客', desc: '随笔与项目记录',
    tab: '博客', tabHref: '/blog', paths: ['/blog'],
  },
  {
    id: 'daily', href: '/daily', name: `${DAILY_NAME} 每日 AI 精选`, desc: '每天用算法从全网筛出最值得看的 AI 动态',
    tab: 'AI 日报', tabHref: '/daily', hidden: true, paths: ['/daily', '/article', '/history'],
  },
  {
    id: 'feed', href: '/feed', name: '动态', desc: '创作者最近 24 小时的学习心得、产品进展与运动日常',
    tab: '动态', tabHref: '/feed', hidden: true, paths: ['/feed'],
  },
  {
    id: 'meet', href: '/meet', name: '社区', desc: '认真介绍自己，认识同频的人',
    tab: '社区', tabHref: '/meet', needsCommunity: true, hidden: true, paths: ['/meet'],
  },
  {
    id: 'lab', href: '/lab', name: '实验室', desc: '互动游戏与白噪音',
    tab: '实验室', tabHref: '/lab', hidden: true, paths: ['/lab'],
  },
  {
    id: 'dream', labGroup: '游戏', href: '/dream', name: '梦想人生', desc: '在西湖边散步，换颗星球去北海道滑雪',
    tab: '梦想人生', tabHref: '/dream', beta: true, hidden: true, paths: ['/dream'],
  },
  {
    id: 'race', labGroup: '游戏', href: '/race', name: '西湖飞车', desc: '和好友绕西湖竞速，挑战杨公堤六连跳',
    tab: '西湖飞车', tabHref: '/race', hidden: true, paths: ['/race'],
  },
  {
    id: 'dark-room', labGroup: '游戏', href: '/dark-room', name: '小黑屋', desc: '从一间寒冷的小黑屋开始，生火、建造、探索',
    tab: '小黑屋', tabHref: '/dark-room', hidden: true, paths: ['/dark-room'],
  },
  {
    id: 'white-noise', labGroup: '放松', href: '/white-noise', name: '白噪音', desc: '听帐篷外的雨声，或壁炉里柴火的噼啪声',
    tab: '白噪音', tabHref: '/white-noise', hidden: true, paths: ['/white-noise'],
  },
];

/** The sections a visitor can see: hidden ones never, community-only ones need the community service. */
export function visibleShelves(communityEnabled: boolean): Shelf[] {
  return SHELVES.filter((shelf) => !shelf.hidden && (!shelf.needsCommunity || communityEnabled));
}

export function labGroups(shelves: Shelf[]) {
  return (['游戏', '放松'] as const)
    .map(label => ({ label, items: shelves.filter(s => s.labGroup === label) }))
    .filter(group => group.items.length > 0);
}

const underPath = (pathname: string, base: string) =>
  base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`);

/** The section a path belongs to, for the active tab; null for about, legal and other site pages. */
export function sectionForPath(pathname: string): SectionId | null {
  return SHELVES.find((shelf) => shelf.paths.some((base) => underPath(pathname, base)))?.id ?? null;
}
