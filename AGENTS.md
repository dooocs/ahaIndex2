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
before merge or deploy. The suite is modular and framework-agnostic so it can
be reused across repositories:

1. **Production-bundle & live-origin DOM/Canvas UI gate** (`npm run eval:ui` /
   `npm run eval:ui:live` -> `scripts/eval-ui-quality.mjs` +
   `scripts/lib/ui-quality-inspector.mjs`, wired into
   `.github/workflows/ui-quality.yml` and `tests/e2e/ui-quality.e2e.mjs`):
   - Audits the real `astro build` static bundle (and live `--origin` URLs)
     across desktop (`1280x800`), mobile (`390x844`), narrow mobile (`320x640`
     on the 5 primary shelves), and interactive states (`:hover`, shelf
     filter/tab switches, drawers, toggles).
   - **Contrast**: WCAG 2.1 AA (`>= 4.5:1` text/controls, `>= 3:1` large text /
     placeholders; pure decorative divider punctuation requires explicit
     `aria-hidden="true"` per SC 1.4.3) across all CSS Color 4/5 formats
     (`oklch`, `color-mix`, etc. via `1x1` Canvas rasterization), CSS gradients
     (worst-stop), photo/URL overlays (Canvas pixel quantile sampling), form
     inputs/placeholders, inline SVG `<text>`, and subtree/gradient `:hover`.
   - **Layout & SVG**: zero horizontal overflow, zero unintentional
     `overflow: hidden` text clipping on controls/badges, zero covered controls
     (`elementFromPoint`), and SVG `<text>` within `viewBox` and enclosing
     `<rect>` boxes without sibling text collisions.
   - **Runtime**: zero `pageerror`, zero `console.error`, zero unexpected
     `>= 400` local asset responses. Keep layout-level CSS resets at zero
     specificity (`:where(...)`) so embedded widgets keep their own colors.
   - Strict routes (`/`, `/startups/**`, `/deals`, `/people/**`, `/blog/**`,
     `/lab`, `/white-noise`, `/membership`, `/login`, and all new routes) allow
     `0` defects; legacy routes in `tests/e2e/ui-quality-baseline.json` allow
     `0` non-contrast defects and ratchet legacy contrast counts downward only.
2. **Primary visual signal & multi-scale clarity gate** (`npm run eval:media` ->
   `scripts/eval-media-signals.py`):
   - Every visible `<img>` loads (`naturalWidth > 0`) with `alt`, no aspect
     stretch, no sliver container collapse, and no `> 2x` blurry upscaling.
   - Content/showcase pages need a primary visual wired to hero, card thumbnail
     and `og:image`. Blog covers live at `public/blog/covers/<slug>.webp`
     (`1280x720`, `<= 250KB`, text-free) and must pass entropy, color balance,
     and `184x103` thumbnail contrast + focal-edge sharpness checks. Inspect the
     generated Hero + `184x103` contact sheet (`--contact-sheet`).
3. **Independent visual appeal rubric** (`scripts/eval-visual-appeal.mjs`):
   - Scores hero + `184x103` thumbnail on stopping power, topic relevance,
     design-system cohesion, multi-scale clarity, and artifact-free execution
     (hard fail if `< 20/25`, any dimension `< 3`, or garbled AI text).
4. **Fault-injection Meta-Evals** (`tests/ui-quality-meta.test.mjs` &
   `tests/media-signals.test.mjs`):
   - Whenever modifying the eval scripts, verify 100% recall against all
     injected visual/media failure fixtures and 0% false positives on controls.

# AdSense & Publisher-Content Policy Gate

Google Publisher Policies strictly prohibit loading `pagead2.googlesyndication.com` /
`adsbygoogle.js` on screens without substantial publisher content. Treat this as a
hard release blocker on every page, layout, and route change:

- **Default-Deny Content Allowlist (`src/lib/adsense.mjs`)**: AdSense scripts may
  ONLY load via `shouldLoadAdsense(Astro.url.pathname, { noindex, ads })` in
  `src/layouts/BaseLayout.astro` on indexable editorial/publisher-content routes
  (`/`, `/startups`, `/startups/<slug>`, `/startups/founders/<slug>`, `/deals`,
  `/people`, `/people/<slug>`, `/blog`, `/blog/<YYYY>/<slug>`, and kept
  `/article/<pid>`). Never revert to a denylist regex or inline unconditional
  `adsbygoogle.js` script tags in individual pages.
- **Hard Exclusions (Zero Violations Allowed)**:
  - **All `noindex` pages** (including `/404`, `/membership`, `/login`,
    `/auth/callback`, `/account`, `/meet/**`, `/blog/edit`, `/blog/post`,
    unwritten `/people/*`, thin `/startups/founders/*`, and retired `/daily/*`).
  - **Error, auth, account, legal, and client loading shell screens** (`/404`,
    `/login`, `/auth/*`, `/account`, `/membership`, `/about`, `/contact`,
    `/privacy`, `/terms`, `/history`, `/shell/*`, `/feed`, `/daily/*`,
    `/subjects/*`).
  - **Pure interactive tools, games, media players, and demo directories**
    (`/lab`, `/dream`, `/race`, `/race/multiplayer`, `/dark-room`,
    `/white-noise`, `/white-noise/*`, and any future Lab demos or utilities).
- **Automated Verification**: Every build/export runs `verifyAdsensePolicy` in
  `scripts/lib/verify-site.mjs` (scanning every `.html` file in `dist/` and
  `export/`), backed by unit tests in `tests/adsense-policy.test.mjs`,
  fault-injection checks in `tests/verify-site.test.mjs`, and full-build
  assertions in `tests/e2e/deploy.e2e.mjs`.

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
