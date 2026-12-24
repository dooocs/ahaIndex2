// Google AdSense publisher-content policy guard.
//
// Google Publisher Policies prohibit loading Google-served ads on screens
// without substantial publisher content (error pages, noindex screens,
// auth/account/legal utilities, client-rendered loading shells, and pure
// interactive tools or games). We enforce a strict default-deny allowlist of
// editorial/publisher-content routes paired with a hard `!noindex` invariant.

export const ADSENSE_CLIENT = 'ca-pub-9054903983954158';
export const ADSENSE_SCRIPT_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;

const ALLOWED_EXACT_PATHS = new Set([
  '/',
  '/startups',
  '/deals',
  '/people',
  '/blog',
]);

const ALLOWED_PREFIX_PATTERNS = [
  /^\/startups\/(?!founders(?:\/|$))[^/]+$/,
  /^\/startups\/founders\/[^/]+$/,
  /^\/people\/[^/]+$/,
  /^\/blog\/\d{4}\/[^/]+$/,
  /^\/article\/[A-Za-z0-9_-]+$/,
];

const ADSENSE_SCRIPT_RE = /pagead2\.googlesyndication\.com|adsbygoogle/i;
const META_TAG_RE = /<meta\b[^>]*>/gi;
const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

export function normalizeAdsensePath(pathname) {
  if (typeof pathname !== 'string' || !pathname.trim()) return '/';
  let clean = pathname.trim().split(/[?#]/, 1)[0];
  if (!clean.startsWith('/')) clean = `/${clean}`;
  clean = clean.replace(/\/{2,}/g, '/');
  if (clean.length > 1 && clean.endsWith('/')) clean = clean.slice(0, -1);
  return clean.toLowerCase();
}

/**
 * Returns true only for editorial/publisher-content routes eligible to load
 * AdSense. Error pages (/404), auth/account/membership, hidden community or
 * loading shells (/meet, /history, /shell, /daily, /feed, /blog/edit,
 * /blog/post), legal/utility pages (/about, /contact, /privacy, /terms), and
 * pure interactive tools/games/directories (/lab, /dream, /race, /dark-room,
 * /white-noise) are denied by default.
 */
export function isAdsenseAllowedPath(pathname) {
  const normalized = normalizeAdsensePath(pathname);
  if (ALLOWED_EXACT_PATHS.has(normalized)) return true;
  return ALLOWED_PREFIX_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function shouldLoadAdsense(pathname, { noindex = false, ads = true } = {}) {
  if (!ads || noindex) return false;
  return isAdsenseAllowedPath(pathname);
}

export function containsAdsenseScript(html) {
  return typeof html === 'string' && ADSENSE_SCRIPT_RE.test(html);
}

export function htmlHasNoindex(html) {
  if (typeof html !== 'string') return false;
  for (const match of html.matchAll(META_TAG_RE)) {
    const tag = match[0];
    let name = '';
    let content = '';
    for (const attr of tag.matchAll(ATTR_RE)) {
      const key = attr[1].toLowerCase();
      const value = attr[2] ?? attr[3] ?? attr[4] ?? '';
      if (key === 'name') name = value.trim().toLowerCase();
      else if (key === 'content') content = value;
    }
    if (name === 'robots' && /\bnoindex\b/i.test(content)) return true;
  }
  return false;
}

export function routeFromDistFile(relPath) {
  const posix = String(relPath ?? '').replaceAll('\\', '/').replace(/^\/+/, '');
  if (posix === 'index.html') return '/';
  if (posix.endsWith('/index.html')) return `/${posix.slice(0, -'/index.html'.length)}`;
  if (posix === '404.html') return '/404';
  return `/${posix}`;
}
