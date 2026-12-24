export const ADSENSE_CLIENT: string;
export const ADSENSE_SCRIPT_SRC: string;

export interface AdsenseOptions {
  noindex?: boolean;
  ads?: boolean;
}

export function normalizeAdsensePath(pathname: string): string;
export function isAdsenseAllowedPath(pathname: string): boolean;
export function shouldLoadAdsense(pathname: string, options?: AdsenseOptions): boolean;
export function containsAdsenseScript(html: string): boolean;
export function htmlHasNoindex(html: string): boolean;
export function routeFromDistFile(relPath: string): string;
