export interface SeoArticleRoutesConfig {
  version?: number;
  retire_unlisted_articles?: boolean;
  retire_daily_archives?: boolean;
  keep_articles?: string[];
  redirects?: Record<string, string>;
}

export interface SeoArticleRoutes {
  version: number;
  active: boolean;
  retire_unlisted_articles: boolean;
  retire_daily_archives: boolean;
  keep_articles: string[];
  redirects: Record<string, string>;
  keepSet: ReadonlySet<string>;
  redirectMap: ReadonlyMap<string, string>;
}

export const CURATED_HOME_LIMIT: number;

export function isLocalSupabaseUrl(url: string | undefined): boolean;
export function isSeoRoutesActive(env?: Record<string, string | undefined>, config?: SeoArticleRoutesConfig): boolean;
export function loadSeoArticleRoutes(options?: {
  config?: SeoArticleRoutesConfig;
  env?: Record<string, string | undefined>;
  active?: boolean;
}): SeoArticleRoutes;
export function isArticleRedirected(pid: string, routes?: SeoArticleRoutes): boolean;
export function isArticleRetired(pid: string, routes?: SeoArticleRoutes): boolean;
export function isArticleIndexable(pid: string, routes?: SeoArticleRoutes): boolean;
export function curatedHomeArticleIds(routes?: SeoArticleRoutes): string[];
