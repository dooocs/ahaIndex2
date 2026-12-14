// Site-wide brand copy. Change names here, not in individual pages.
export const SITE_NAME = '向上研究所';
export const HOME_TAB_TITLE = '向上研究所 · OPC 一人公司实战案例与 AI 机会索引 | AmazingIndex';
export const HOME_DESCRIPTION = '专为一人公司（OPC）与独立开发者打造的实战情报库：真实盈利产品拆解、高信号 AI 机会日报、国内免费 AI 算力与工具省钱清单。';
export const DAILY_HOME_TITLE = 'AI 机会日报 · 每日 OPC 高信号精选 | 向上研究所';
export const SITE_SLOGAN = '遇见最好的自己';
export const SITE_INTRO = '地球ONLINE的终极命题，就是不断地学习、不断地思考、不断地尝试，直到遇见最好的自己；';
export const SITE_DESCRIPTION = SITE_INTRO;

// The daily AI briefing keeps its original name as a column of the site.
export const DAILY_NAME = 'AmazingIndex';
export const DAILY_TAGLINE = '每日 AI 精选';

export const SITE_URL = 'https://www.amazingindex.com';

/** Title suffix for site-level pages (about, legal, community, subjects). */
export function siteTitle(page: string): string {
  return `${page} | ${SITE_NAME}`;
}

export type SectionId = 'daily' | 'deals' | 'feed' | 'startups' | 'people' | 'blog' | 'meet' | 'dream' | 'race' | 'dark-room' | 'search' | 'pricing';

/**
 * One section of the site. The tab bar and the About page share this list.
 */
export interface Shelf {
  id: SectionId;
  /** Where the shelf list links to. */
  href: string;
  name: string;
  desc: string;
  /** The tab bar's label and link (the daily tab opens the homepage). */
  tab: string;
  tabHref: string;
  /** Small "beta" mark after the tab label. */
  beta?: boolean;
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
    id: 'daily', href: '/daily', name: `${DAILY_NAME} 每日 AI 精选`, desc: '每天用算法从全网筛出最值得看的 AI 动态',
    tab: 'AI 机会日报', tabHref: '/daily', paths: ['/daily', '/article', '/history'],
  },
  {
    id: 'deals', href: '/deals', name: '省钱清单', desc: '查看中国大陆用户可以领取的优惠、适用人群和领取条件',
    tab: '省钱清单', tabHref: '/deals', paths: ['/deals'],
  },
  {
    id: 'feed', href: '/feed', name: '动态', desc: '创作者最近 24 小时的学习心得、产品进展与运动日常',
    tab: '动态', tabHref: '/feed', paths: ['/feed'],
  },
  {
    id: 'startups', href: '/startups', name: '创业', desc: '看创业者如何找到付费客户，核对产品的收入记录和增长历程',
    tab: '创业案例', tabHref: '/startups', paths: ['/startups'],
  },
  {
    id: 'people', href: '/people', name: '人物', desc: '以人为镜：他们做成了什么，在风口浪尖上怎么选择',
    tab: '人物', tabHref: '/people', paths: ['/people'],
  },
  {
    id: 'blog', href: '/blog', name: '博客', desc: '随笔与项目记录',
    tab: '博客', tabHref: '/blog', paths: ['/blog'],
  },
  {
    id: 'meet', href: '/meet', name: '相亲贴', desc: '别等遇见。去找，找一个喜欢的人',
    tab: '相亲贴', tabHref: '/meet', needsCommunity: true, paths: ['/meet'],
  },
  {
    id: 'dream', href: '/dream', name: '梦想人生', desc: '在小星球上逛逛你想要的生活：杭州的家和西湖，北海道和崇礼的雪场',
    tab: '梦想人生', tabHref: '/dream', beta: true, paths: ['/dream'],
  },
  {
    id: 'race', href: '/race', name: '西湖飞车', desc: '绕西湖一圈的卡通赛车：断桥、白堤、孤山，杨公堤六连跳，三台山发卡弯，雷峰塔',
    tab: '西湖飞车', tabHref: '/race', paths: ['/race'],
  },
  {
    id: 'dark-room', href: '/dark-room', name: '小黑屋', desc: '从一间寒冷的小黑屋开始，生火、建造、探索',
    tab: '小黑屋', tabHref: '/dark-room', paths: ['/dark-room'],
  },
];

export const MAIN_NAV = [
  { id: 'startups', label: '创业案例', href: '/startups' },
  { id: 'daily', label: 'AI 机会日报', href: '/daily' },
  { id: 'deals', label: '省钱清单', href: '/deals' },
  { id: 'search', label: '搜索', href: '/search' },
  { id: 'pricing', label: '创始会员', href: '/pricing' },
] as const;
export const labShelves = SHELVES.filter(s => ['race', 'dark-room', 'dream'].includes(s.id));

/** The sections a visitor can see: hidden ones never, community-only ones need the community service. */
export function visibleShelves(communityEnabled: boolean): Shelf[] {
  return SHELVES.filter((shelf) => !shelf.hidden && (!shelf.needsCommunity || communityEnabled));
}

const underPath = (pathname: string, base: string) =>
  base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`);

/** The section a path belongs to, for the active tab; null for about, legal and other site pages. */
export function sectionForPath(pathname: string): SectionId | null {
  if (underPath(pathname, '/search')) return 'search';
  if (underPath(pathname, '/pricing')) return 'pricing';
  return SHELVES.find((shelf) => shelf.paths.some((base) => underPath(pathname, base)))?.id ?? null;
}
