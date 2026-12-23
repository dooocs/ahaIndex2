import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Dev server only: in production, OSS serves per-URL copies of the shell pages
 * and /data/*.json from the export script. Locally, map those URLs to the shell
 * routes and serve data from ./export (run `npm run build && npm run export:data` once).
 */
function devSiteData() {
  const exportDir = path.resolve('export');
  const blogMediaDir = path.resolve('.deploy/blog-media');
  const mediaTypes = {
    '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  };
  return {
    name: 'dev-site-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname.startsWith('/blog/media/')) {
          const rel = path.normalize(url.pathname).replace(/^[/\\]+/, '');
          const localFile = path.join(blogMediaDir, rel);
          if (localFile.startsWith(blogMediaDir)) {
            try {
              res.setHeader('Content-Type', mediaTypes[path.extname(localFile).toLowerCase()] || 'application/octet-stream');
              res.end(await readFile(localFile));
              return;
            } catch { /* fall through to Supabase Storage proxy when configured */ }
          }
          const supaUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
          const supaKey = (process.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
          const objectPath = url.pathname.slice('/blog/media/'.length);
          if (supaUrl && supaKey && /^[0-9a-f-]+\/[0-9a-f-]+\.[a-z0-9]+$/i.test(objectPath)) {
            const headers = { apikey: supaKey, Authorization: `Bearer ${supaKey}` };
            for (const prefix of ['/storage/v1/object/authenticated/blog-media/', '/storage/v1/object/blog-media/']) {
              try {
                const upstream = await fetch(`${supaUrl}${prefix}${objectPath}`, { headers });
                if (upstream.ok) {
                  res.setHeader('Content-Type', upstream.headers.get('content-type') || mediaTypes[path.extname(objectPath).toLowerCase()] || 'application/octet-stream');
                  res.end(Buffer.from(await upstream.arrayBuffer()));
                  return;
                }
              } catch { /* try next */ }
            }
          }
          return next();
        }
        if (url.pathname.startsWith('/data/') && url.pathname.endsWith('.json')) {
          const file = path.join(exportDir, path.normalize(url.pathname));
          if (!file.startsWith(exportDir)) return next();
          try {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(await readFile(file));
          } catch {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Run `npm run build && npm run export:data` to create ./export' }));
          }
          return;
        }
        if (/^\/daily\/?$/.test(url.pathname)) req.url = `/shell/daily-year/${url.search}`;
        else if (/^\/daily\/\d{4}-\d{2}\/?$/.test(url.pathname)) req.url = '/shell/daily-month/';
        next();
      });
    },
  };
}

export default defineConfig({
  site: 'https://www.amazingindex.com',
  vite: {
    plugins: [tailwindcss(), devSiteData()],
    optimizeDeps: {
      // Pre-bundle the lazy comment widget so its first dev request survives a cold cache.
      include: ['@supabase/supabase-js', 'lucide', 'giscus'],
    },
  },
  build: {
    format: 'directory',
  },
});
