import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { blogDiagramCount, blogId, isSafeBlogSvg } from '../src/lib/blog-content.ts';
import { mergePublishedBlogPosts } from '../src/lib/blog-data.ts';
import { buildEditorialBlogPosts, getEditorialBlogPosts } from '../src/lib/blog-editorial.ts';
import { renderBlogDoc, sanitizeBlogSvgString } from '../src/lib/blog-render.ts';
import { isValidBlogSlugPath } from '../src/lib/blog-slug.ts';
import { estimateTextWidth } from '../src/data/blog/svg-kit.ts';

const EXPECTED_WAVE1_SLUGS = [
  '2026/us-apple-gift-card-guide',
  '2026/perfectpixel-8-direction-game-sprites',
  '2026/linkswift-cloud-drive-direct-download',
  '2026/virtuoso-bridge-lite-ic-design-automation',
  '2026/billion-context-llm-compression',
  '2026/rsinfer-hot-reload-llm-engine',
  '2026/basalt-blackwell-local-llm-engine',
  '2026/crossover-apple-silicon-without-rosetta',
  '2026/open-source-ai-bazi-ziwei-doushu',
  '2026/freefall-macos-voice-screen-agent',
];

const EXPECTED_WAVE2_SLUGS = [
  '2026/codex-maxxing-long-running-agent-workflows',
  '2026/opensky-cross-platform-desktop-voice-agent',
  '2026/popagent-local-ui-for-claude-code-and-codex',
  '2026/flyx-zero-dependency-local-llm-engine',
  '2026/universal-epic-income-future-civilization',
  '2026/meta-muse-free-tokens-and-api-guide',
  '2026/ai-jailbreak-prompts-red-teaming-and-defense',
];

const EXPECTED_EDITORIAL_SLUGS = [
  ...EXPECTED_WAVE1_SLUGS,
  ...EXPECTED_WAVE2_SLUGS,
];

function assertNoSvgTextOverflow(svg, label) {
  const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(vb, `Missing viewBox on ${label}`);
  const canvasW = Number(vb[1]);
  const canvasH = Number(vb[2]);
  const rects = [...svg.matchAll(/<rect\b([^>]*)\/>/g)]
    .map((m) => ({
      x: Number(m[1].match(/\bx="([^"]+)"/)?.[1] ?? 0),
      y: Number(m[1].match(/\by="([^"]+)"/)?.[1] ?? 0),
      w: Number(m[1].match(/\bwidth="([^"]+)"/)?.[1] ?? 0),
      h: Number(m[1].match(/\bheight="([^"]+)"/)?.[1] ?? 0),
    }))
    .filter((r) => r.w > 40 && r.h >= 24 && r.w < canvasW - 10);

  for (const match of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const attrs = match[1];
    const txt = match[2]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"');
    const x = Number(attrs.match(/\bx="([^"]+)"/)?.[1] ?? 0);
    const y = Number(attrs.match(/\by="([^"]+)"/)?.[1] ?? 0);
    const fs = Number(attrs.match(/font-size="([^"]+)"/)?.[1] ?? 12);
    const anchor = attrs.match(/text-anchor="([^"]+)"/)?.[1] ?? 'start';
    const tw = estimateTextWidth(txt, fs);
    const left = anchor === 'middle' ? x - tw / 2 : x;
    const right = anchor === 'middle' ? x + tw / 2 : x + tw;

    assert.ok(
      left >= 4 && right <= canvasW - 4 && y >= 10 && y <= canvasH - 2,
      `Canvas overflow in ${label}: "${txt}" [${left.toFixed(0)}..${right.toFixed(0)}] y=${y}/${canvasH}`,
    );

    const host = rects
      .filter((r) => x >= r.x + 2 && x <= r.x + r.w - 2 && y >= r.y + 4 && y <= r.y + r.h - 2)
      .sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (host) {
      assert.ok(
        left >= host.x + 2 && right <= host.x + host.w - 2,
        `Box overflow in ${label}: "${txt}" [${left.toFixed(0)}..${right.toFixed(0)}] box=[${host.x}..${host.x + host.w}]`,
      );
    }
  }
}

test('Editorial SSG posts expose all valid slugs, safe inline SVG diagrams, unique marker IDs, and concise copy', () => {
  const posts = getEditorialBlogPosts();
  assert.equal(posts.length, EXPECTED_EDITORIAL_SLUGS.length);

  const slugs = posts.map((post) => post.slug);
  assert.deepEqual([...slugs].sort(), [...EXPECTED_EDITORIAL_SLUGS].sort());

  const seenIds = new Set();
  const seenMarkerIds = new Set();

  for (const post of posts) {
    assert.match(post.id, blogId, `Invalid UUIDv4 for ${post.slug}`);
    assert.ok(!seenIds.has(post.id), `Duplicate ID: ${post.id}`);
    seenIds.add(post.id);

    assert.equal(post.source, 'editorial');
    assert.equal(isValidBlogSlugPath(post.slug), true, `Invalid slug: ${post.slug}`);
    assert.equal(post.path, `/blog/${post.slug}`);
    assert.ok(post.title.length >= 10 && post.title.length <= 80, `Title length out of range: ${post.title}`);
    assert.ok(post.summary.length >= 30 && post.summary.length <= 200, `Summary length out of range: ${post.slug}`);
    assert.ok(post.tags.length >= 2, `Missing tags on ${post.slug}`);

    // Diagram-first constraint: Wave 1 posts ship >=2 safe inline SVG diagrams (except streamlined quick-copy guides).
    const diagramCount = blogDiagramCount(post.doc);
    if (post.slug !== '2026/us-apple-gift-card-guide') {
      assert.ok(diagramCount >= 2, `Expected >=2 diagrams on ${post.slug}, got ${diagramCount}`);
    }

    // Validate every SVG passes isSafeBlogSvg and sanitizeBlogSvgString cleanly with unique marker IDs.
    const rendered = renderBlogDoc(post.id, post.doc);
    assert.ok(!rendered.bodyHtml.includes('diagram-placeholder'), `Diagram failed sanitization in ${post.slug}`);
    assert.ok(rendered.toc.length >= 2, `Expected TOC entries on ${post.slug}`);

    const diagramNodes = (post.doc.content ?? []).filter((node) => node.type === 'blogDiagram');
    assert.equal(diagramNodes.length, diagramCount);
    diagramNodes.forEach((node, idx) => {
      const rawSvg = String(node.attrs?.svg ?? '');
      assert.equal(isSafeBlogSvg(rawSvg), true, `Unsafe SVG in ${post.slug}`);
      const cleaned = sanitizeBlogSvgString(rawSvg);
      assert.ok(cleaned && cleaned.includes('viewBox="0 0 800 '), `Sanitized SVG missing viewBox in ${post.slug}`);
      assert.ok(!cleaned.includes('<foreignObject'), `Forbidden foreignObject in ${post.slug}`);
      assertNoSvgTextOverflow(cleaned, `${post.slug}#${idx + 1}`);
      for (const match of cleaned.matchAll(/<marker\b[^>]*\bid="([^"]+)"/g)) {
        const markerId = match[1];
        assert.ok(!seenMarkerIds.has(markerId), `Duplicate SVG marker ID across Wave 1: ${markerId}`);
        seenMarkerIds.add(markerId);
      }
    });

    // Concise writing check: keep readable prose tight while allowing deep live-doc guides with tables.
    assert.ok(post.plainText.length >= 250 && post.plainText.length <= 6500, `Unexpected plainText length (${post.plainText.length}) on ${post.slug}`);

    // Verify all repo-managed static blogImage paths exist on disk.
    for (const node of post.doc.content ?? []) {
      if (node.type === 'blogImage') {
        const src = String(node.attrs?.src ?? '');
        const imgFile = new URL(`../public${src}`, import.meta.url);
        assert.ok(statSync(imgFile).size > 0, `Missing static blogImage on disk: ${src}`);
      }
    }
  }

  // Commercial partner links on upgraded guides carry rel="noopener sponsored".
  for (const slug of [
    '2026/crossover-apple-silicon-without-rosetta',
    '2026/freefall-macos-voice-screen-agent',
    '2026/linkswift-cloud-drive-direct-download',
  ]) {
    const post = posts.find((item) => item.slug === slug);
    assert.ok(post, `Missing upgraded post ${slug}`);
    const html = renderBlogDoc(post.id, post.doc).bodyHtml;
    assert.match(html, /rel="noopener sponsored"/, `Expected sponsored links on ${slug}`);
    assert.match(html, /<table class="blog-table">/, `Expected data table on ${slug}`);
    assert.doesNotMatch(html, /一键复制给 AI/, `Leaked Apple Gift Card JSON label on ${slug}`);
  }

  // Interactive guides preserved on A01 and A02.
  const a01 = posts.find((post) => post.slug === '2026/us-apple-gift-card-guide');
  const a02 = posts.find((post) => post.slug === '2026/perfectpixel-8-direction-game-sprites');
  assert.equal(a01?.interactiveGuide, 'apple-gift-card');
  assert.equal(a02?.interactiveGuide, 'perfect-pixel');
});

test('mergePublishedBlogPosts gives Supabase DB posts precedence on slug collision and preserves sort order', () => {
  const editorial = getEditorialBlogPosts();
  const dbOverride = {
    ...editorial[0],
    id: 'ffffffff-2026-4101-8000-000000000099',
    title: 'DB Override Version',
    publishedUpdatedAt: new Date(Date.parse(editorial[0].publishedUpdatedAt) + 60_000).toISOString(),
    source: 'supabase',
  };
  const merged = mergePublishedBlogPosts([dbOverride], editorial);
  assert.equal(merged.length, editorial.length);
  assert.equal(merged[0].slug, dbOverride.slug);
  assert.equal(merged[0].title, 'DB Override Version');
  assert.equal(merged[0].source, 'supabase');
  assert.equal(merged[1].source, 'editorial');
});

test('buildEditorialBlogPosts rejects invalid UUIDs and duplicate slugs', () => {
  const sample = getEditorialBlogPosts()[0];
  assert.throws(
    () => buildEditorialBlogPosts([{ ...sample, id: 'not-a-uuid' }]),
    /Invalid editorial blog post UUID/,
  );
  assert.throws(
    () => buildEditorialBlogPosts([
      { ...sample, id: 'b0100000-2026-4101-8000-000000000001' },
      { ...sample, id: 'b0200000-2026-4102-8000-000000000002' },
    ]),
    /Duplicate editorial blog slug path/,
  );
});

test('every editorial post ships a valid 1280x720 WebP cover wired to list/og metadata', () => {
  for (const post of getEditorialBlogPosts()) {
    assert.ok(post.cover, `cover missing for ${post.slug}`);
    assert.equal(post.cover.url, `/blog/covers/${post.slugName}.webp`);
    assert.ok(post.cover.alt.length >= 8, `alt too short for ${post.slug}`);
    const file = new URL(`../public${post.cover.url}`, import.meta.url);
    const size = statSync(file).size;
    assert.ok(size > 8_000 && size <= 250_000, `${post.slug} cover size ${size}`);
    const buf = readFileSync(file);
    assert.equal(buf.subarray(0, 4).toString(), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString(), 'WEBP');
    // VP8 / VP8X / VP8L: read canvas size from the lossy VP8 header when present.
    if (buf.subarray(12, 16).toString() === 'VP8 ') {
      assert.equal(buf.readUInt16LE(26) & 0x3fff, 1280);
      assert.equal(buf.readUInt16LE(28) & 0x3fff, 720);
    }
  }
});
