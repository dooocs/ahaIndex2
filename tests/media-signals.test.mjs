// Tests for primary-visual pixel signal quality gate + VLM rubric gate enforcement.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { evaluateVlmRubric } from '../scripts/eval-visual-appeal.mjs';

const hasPillow = spawnSync('python3', ['-c', 'import PIL'], { stdio: 'ignore' }).status === 0;

test('eval-media-signals.py passes all real Wave 1 covers and renders multi-scale contact sheet', t => {
  if (!hasPillow && process.env.REQUIRE_PILLOW !== '1') {
    t.skip('python3 Pillow not installed in Node-only job; enforced by UI & Visual Quality Gate');
    return;
  }
  assert.ok(hasPillow, 'Pillow must be installed when REQUIRE_PILLOW=1');
  const work = mkdtempSync(path.join(tmpdir(), 'aha-media-eval-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const sheetPath = path.join(work, 'contact-sheet.png');

  const raw = execFileSync(
    'python3',
    ['scripts/eval-media-signals.py', '--dir', 'public/blog/covers', '--contact-sheet', sheetPath, '--json'],
    { encoding: 'utf8' },
  );
  const report = JSON.parse(raw);
  assert.ok(report.total >= 10, `expected >=10 covers, got ${report.total}`);
  assert.equal(report.failed, 0, JSON.stringify(report.results.filter(r => !r.ok), null, 2));
  assert.ok(existsSync(sheetPath) && statSync(sheetPath).size > 40_000, 'contact sheet PNG generated');
});

test('Meta-Eval: eval-media-signals.py rejects blank, washed-out, heavily blurred, wrong-dimension, and whiteout WebP images', t => {
  if (!hasPillow && process.env.REQUIRE_PILLOW !== '1') {
    t.skip('python3 Pillow not installed in Node-only job; enforced by UI & Visual Quality Gate');
    return;
  }
  assert.ok(hasPillow, 'Pillow must be installed when REQUIRE_PILLOW=1');
  const work = mkdtempSync(path.join(tmpdir(), 'aha-media-faults-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));

  execFileSync('python3', [
    '-c',
    `
import sys
from pathlib import Path
from PIL import Image, ImageFilter

out = Path(sys.argv[1])
# 1. Solid cream blank 1280x720 WebP (passes naive dimension & byte check if noisy metadata or simple check)
Image.new('RGB', (1280, 720), (250, 247, 239)).save(out / '1-solid-blank.webp', 'WEBP', lossless=True)

# 2. Washed low-contrast rectangle
washed = Image.new('RGB', (1280, 720), (245, 241, 233))
for x in range(420, 860):
    for y in range(220, 500):
        washed.putpixel((x, y), (236, 231, 222))
washed.save(out / '2-washed-low-contrast.webp', 'WEBP', lossless=True)

# 3. Heavily blurred real cover (high entropy & dynamic range, but muddy at 184px thumbnail)
real = Image.open('public/blog/covers/rsinfer-hot-reload-llm-engine.webp').convert('RGB')
real.filter(ImageFilter.GaussianBlur(radius=30)).save(out / '3-blurry-mud.webp', 'WEBP', quality=92)

# 4. Wrong dimensions (800x600)
real.resize((800, 600)).save(out / '4-wrong-dims.webp', 'WEBP', quality=85)

# 5. Pure whiteout clipped image (>80% pure #ffffff)
white = Image.new('RGB', (1280, 720), (255, 255, 255))
white.paste(real.resize((240, 135)), (520, 292))
white.save(out / '5-whiteout.webp', 'WEBP', quality=90)
`,
    work,
  ]);

  const proc = spawnSync(
    'python3',
    ['scripts/eval-media-signals.py', '--dir', work, '--min-bytes', '100', '--json'],
    { encoding: 'utf8' },
  );
  assert.equal(proc.status, 1, 'eval-media-signals.py must exit non-zero on defective images');
  const report = JSON.parse(proc.stdout);
  assert.equal(report.total, 5);
  assert.equal(report.failed, 5, `Some defective covers slipped through:\n${proc.stdout}`);

  const byName = Object.fromEntries(report.results.map(r => [r.name, r.problems.join(' | ')]));
  assert.match(byName['1-solid-blank.webp'], /low visual entropy|monotone palette/);
  assert.match(byName['2-washed-low-contrast.webp'], /low visual entropy|low thumbnail contrast/);
  assert.match(byName['3-blurry-mud.webp'], /blurry or detail-starved focal subject/);
  assert.match(byName['4-wrong-dims.webp'], /dimensions 800x600 != 1280x720/);
  assert.match(byName['5-whiteout.webp'], /excessive pure-white\/black clipping/);
});

test('evaluateVlmRubric enforces hard total, per-dimension, garbled-text, and artifact gates', () => {
  assert.equal(
    evaluateVlmRubric({
      scores: { stopping_power: 4, topic_relevance: 5, style_cohesion: 4, thumbnail_clarity: 4, artifact_free: 4 },
      has_garbled_text: false,
      has_ai_artifacts: false,
    }).ok,
    true,
  );
  // High total (21/25), but garbled AI text -> MUST fail
  const garbled = evaluateVlmRubric({
    scores: { stopping_power: 5, topic_relevance: 5, style_cohesion: 4, thumbnail_clarity: 4, artifact_free: 3 },
    has_garbled_text: true,
    has_ai_artifacts: false,
  });
  assert.equal(garbled.ok, false);
  assert.match(garbled.problems.join(','), /garbled/);

  // High total (20/25), but thumbnail_clarity=2 -> MUST fail
  const weakThumb = evaluateVlmRubric({
    scores: { stopping_power: 5, topic_relevance: 5, style_cohesion: 4, thumbnail_clarity: 2, artifact_free: 4 },
    has_garbled_text: false,
    has_ai_artifacts: false,
  });
  assert.equal(weakThumb.ok, false);
  assert.match(weakThumb.problems.join(','), /thumbnail_clarity scored 2\/5/);
});
