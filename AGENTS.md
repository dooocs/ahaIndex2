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
