# Website administration

- Administration controls are exclusive to the verified account
  `szqsunny@outlook.com`. Apply this rule to future management features.
- Hide management controls by default. Reveal them only after the real Auth
  identity and the Function's pinned `site_owner` check both succeed.
- All administration writes must pass through a Function using
  `authorizeSiteOwner`; SQL dispatchers also check `site_admin_authorize`.
  Reuse these guards rather than creating separate email allowlists or
  client-only permissions. Do not trust request-supplied email/account IDs,
  editable user metadata, localStorage, or hidden UI as authorization.
- Keep privileged keys server-side. Never retrieve production credentials just
  to design or test a management interface. Use isolated fixtures for tests.
- People source data and manual photos belong to the Aliyun project. Keep the
  official news Supabase database as the existing read-only build snapshot.

See `sql/site-admin/README.md` for the owner binding and deployment order.

# Web UI & visual quality evals

Apply to every user-facing page, layout, embedded widget and media change
before merge or deploy. Automated gates live in
`tests/e2e/ui-quality.e2e.mjs`; add new routes to its `ROUTES` list.

- **Contrast**: computed WCAG contrast (alpha-composited backgrounds) must be
  >= 4.5:1 for text/controls and >= 3:1 for large text, at 1280x800 and
  390x844, including widgets embedded inside another layout shell.
- **Layout**: no unintended horizontal overflow; primary controls are not
  covered by other elements; inline SVG text stays inside its viewBox.
- **Media**: every visible `<img>` loads (`naturalWidth > 0`) with `alt`, no
  distortion. Content/showcase pages need a purposeful primary visual wired to
  the hero, card thumbnail and `og:image`. Blog covers live at
  `public/blog/covers/<slug>.webp` (1280x720, <= 250KB, text-free). Review new
  visuals at full size and ~180px thumbnail: stopping power, topic relevance,
  site-style cohesion, multi-scale clarity, no AI artifacts (pass >= 20/25).
- **Runtime**: zero `pageerror` / `console.error` on load.
- Keep layout-level CSS resets at zero specificity (`:where(...)`) so they
  never override colors of embedded components.

# Site Architecture & Engineering Guide

## Product Scope & Navigation

- Primary navigation (`src/lib/site.ts` `SHELVES`) focuses strictly on core
  verified builder sections: `/` (`home` Case-First front page), `/startups`,
  `/deals`, `/people`, and `/blog`.
- Retired or experimental sections (`daily`, `feed`, `meet`, `lab`, `dream`,
  `race`, `dark-room`, `white-noise`) remain `hidden: true` so direct URLs keep
  working without cluttering primary navigation. Do not add new entertainment or
  unfocused shelves without explicit product direction.

## Data & AI-Native Endpoints

- `/deals` (`src/pages/deals.astro`), `/llms.txt` (`src/pages/llms.txt.ts`), and
  `/api/v1/verified-deals.json` (`src/pages/api/v1/verified-deals.json.ts`)
  consume `src/data/free-resources.json` and `src/data/deals.json` produced by
  `dooocs/ahaIndexSync`.
- Never bypass `currentResources` (`src/lib/free-resources.ts`) or `isCurrent` /
  `dealUntil` (`src/lib/deals.ts`) verification windows, and never expose
  unverified candidate fields or redemption codes in public endpoints.
- Repo-managed SSG blog posts live under `src/data/blog/` and merge with
  published Supabase `public.blog_posts` via `src/lib/blog-editorial.ts` and
  `src/lib/blog-data.ts`.
- Legacy `/article/<pid>` 301 redirects and 410 retirements are governed by
  `src/data/seo-article-routes.json` and deployed to Alibaba Cloud CDN via
  `scripts/deploy_cdn_edgescript.py`.

## Build, Deploy & Verification

Run from the `ahaIndex2` repository root (Node.js >= 22.12, Python 3.12):

```bash
npm test
python3 -m unittest discover tests -p "test_*.py"
npm run build
```

- OSS staging and CDN refresh logic lives in `scripts/lib/deploy-files.mjs` and
  `scripts/deploy-oss.sh`. Keep pure helper modules free of Vite-only macros
  (`import.meta.glob`) when they are imported by `node --experimental-strip-types --test`.
- Check `git status -sb` before editing, use `codex/<description>` feature
  branches, and run narrow verification tests before opening a PR via `gh`.
