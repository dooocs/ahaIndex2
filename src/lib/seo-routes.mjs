import rawRoutes from '../data/seo-article-routes.json' with { type: 'json' };

export const CURATED_HOME_LIMIT = 20;

export function isLocalSupabaseUrl(url) {
  if (!url) return false;
  try {
    const { hostname } = new URL(url);
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
  } catch {
    return false;
  }
}

export function isSeoRoutesActive(env = process.env, config = rawRoutes) {
  if (env?.SEO_ROUTES_DISABLED === '1') return false;
  const hasRules = Boolean(
    config?.retire_unlisted_articles
    || config?.retire_daily_archives
    || Object.keys(config?.redirects ?? {}).length > 0,
  );
  if (!hasRules) return false;
  if (env?.SEO_ROUTES_ENABLED === '1') return true;
  if (isLocalSupabaseUrl(env?.SUPABASE_URL)) return false;
  return true;
}

export function loadSeoArticleRoutes(options = {}) {
  const config = options.config ?? rawRoutes;
  const env = options.env ?? process.env;
  const active = options.active ?? isSeoRoutesActive(env, config);

  const keepArticles = [];
  const keepSet = new Set();
  for (const pid of Array.isArray(config?.keep_articles) ? config.keep_articles : []) {
    if (typeof pid !== 'string') continue;
    const clean = pid.trim();
    if (!clean || keepSet.has(clean)) continue;
    keepSet.add(clean);
    keepArticles.push(clean);
  }

  const redirects = {};
  const redirectMap = new Map();
  if (config?.redirects && typeof config.redirects === 'object') {
    for (const [pid, target] of Object.entries(config.redirects)) {
      if (typeof pid !== 'string' || typeof target !== 'string') continue;
      const cleanPid = pid.trim();
      const cleanTarget = target.trim();
      if (!cleanPid || !cleanTarget) continue;
      redirects[cleanPid] = cleanTarget;
      redirectMap.set(cleanPid, cleanTarget);
    }
  }

  return {
    version: Number(config?.version ?? 1),
    active,
    retire_unlisted_articles: active && Boolean(config?.retire_unlisted_articles),
    retire_daily_archives: active && Boolean(config?.retire_daily_archives),
    keep_articles: keepArticles,
    redirects,
    keepSet,
    redirectMap,
  };
}

export function isArticleRedirected(pid, routes = loadSeoArticleRoutes()) {
  return Boolean(routes.active && routes.redirectMap.has(pid));
}

export function isArticleRetired(pid, routes = loadSeoArticleRoutes()) {
  return Boolean(routes.retire_unlisted_articles && !routes.keepSet.has(pid) && !routes.redirectMap.has(pid));
}

export function isArticleIndexable(pid, routes = loadSeoArticleRoutes()) {
  if (!routes.active) return true;
  if (routes.redirectMap.has(pid)) return false;
  if (routes.retire_unlisted_articles) return routes.keepSet.has(pid);
  return true;
}

export function curatedHomeArticleIds(routes = loadSeoArticleRoutes()) {
  return routes.keep_articles.filter((pid) => isArticleIndexable(pid, routes));
}
