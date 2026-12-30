#!/usr/bin/env node
// Independent VLM Visual Appeal & Artifact Judge (project-agnostic, zero npm deps).
// Evaluates primary visuals at BOTH full hero scale and 184x103 card thumbnail scale
// against a strict 5-dimension JSON rubric using an independent multimodal model
// (supports OpenAI-compatible vision endpoints: VLM_JUDGE_API_KEY or GH_MODELS_TOKEN).
//
// Pass criteria enforced deterministically in code (never trusting raw model "verdict"):
//   - total score >= 20 / 25
//   - every individual dimension >= 3 / 5
//   - has_garbled_text === false
//   - has_ai_artifacts === false

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

export const DIMENSIONS = [
  'stopping_power',
  'topic_relevance',
  'style_cohesion',
  'thumbnail_clarity',
  'artifact_free',
];

/**
 * Deterministically validates a structured VLM judge response against hard rubric gates.
 */
export function evaluateVlmRubric(judgment, { minTotal = 20, minDimension = 3 } = {}) {
  const problems = [];
  if (!judgment || typeof judgment !== 'object' || typeof judgment.scores !== 'object') {
    return { ok: false, total: 0, problems: ['malformed VLM judgment payload'] };
  }
  let total = 0;
  for (const dim of DIMENSIONS) {
    const score = Number(judgment.scores[dim]);
    if (!Number.isFinite(score) || score < 1 || score > 5) {
      problems.push(`invalid score for ${dim}: ${judgment.scores[dim]}`);
      continue;
    }
    total += score;
    if (score < minDimension) {
      problems.push(`${dim} scored ${score}/5 (< ${minDimension})`);
    }
  }
  if (total < minTotal) {
    problems.push(`total score ${total}/25 (< ${minTotal})`);
  }
  if (judgment.has_garbled_text === true) {
    problems.push('detected garbled/unreadable text inside visual');
  }
  if (judgment.has_ai_artifacts === true) {
    problems.push('detected AI anatomy/rendering artifacts or messy chrome');
  }
  return { ok: problems.length === 0, total, problems };
}

function makeHeroAndThumbDataUrls(imagePath) {
  const py = `
import base64, io, json, sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
hero_buf = io.BytesIO()
im.resize((960, 540), Image.Resampling.LANCZOS).save(hero_buf, 'JPEG', quality=85)
thumb_buf = io.BytesIO()
im.resize((184, 103), Image.Resampling.LANCZOS).save(thumb_buf, 'PNG')
print(json.dumps({
  "hero": "data:image/jpeg;base64," + base64.b64encode(hero_buf.getvalue()).decode(),
  "thumb": "data:image/png;base64," + base64.b64encode(thumb_buf.getvalue()).decode(),
}))
`;
  const raw = execFileSync('python3', ['-c', py, imagePath], { encoding: 'utf8' });
  return JSON.parse(raw);
}

function discoverBlogCoverContext(repoRoot) {
  const map = new Map();
  const blogDir = path.join(repoRoot, 'src/data/blog');
  if (!existsSync(blogDir)) return map;
  for (const entry of readdirSync(blogDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^wave\d+$/.test(entry.name)) continue;
    const wavePath = path.join(blogDir, entry.name);
    for (const file of readdirSync(wavePath)) {
      if (!/^[abc]\d+-.*\.ts$/.test(file)) continue;
      const src = readFileSync(path.join(wavePath, file), 'utf8');
      const slug = src.match(/^\s*slug:\s*'(\d{4}\/([^']+))'/m)?.[2];
      const title = src.match(/^\s*title:\s*'([^']+)'/m)?.[1];
      const summary = src.match(/^\s*summary:\s*'([^']+)'/m)?.[1];
      if (slug) map.set(slug, { title: title || slug, summary: summary || '' });
    }
  }
  return map;
}

async function judgeOneVisual({ apiKey, baseUrl, model, styleGuide, item }) {
  const { hero, thumb } = makeHeroAndThumbDataUrls(item.file);
  const prompt = [
    'You are an independent strict UI/editorial art director auditing a website primary visual.',
    `Design system guide: ${styleGuide}`,
    `Page topic title: ${item.title}`,
    item.summary ? `Page summary: ${item.summary}` : '',
    'Image 1 is the full 16:9 hero image. Image 2 is the exact 184x103 card thumbnail shown in lists.',
    'Score strictly from 1 (poor) to 5 (excellent) on each criterion:',
    '1. stopping_power: visual hook, focal hierarchy, composition balance.',
    '2. topic_relevance: clear visual metaphor or subject directly tied to the topic (not generic filler).',
    '3. style_cohesion: matches the design system palette and tone.',
    '4. thumbnail_clarity: focal subject remains immediately recognizable in Image 2 (184x103).',
    '5. artifact_free: clean execution without garbled AI pseudo-letters, deformed shapes, watermarks, or raw browser clutter.',
    'Return ONLY valid JSON matching:',
    '{"scores":{"stopping_power":int,"topic_relevance":int,"style_cohesion":int,"thumbnail_clarity":int,"artifact_free":int},"has_garbled_text":bool,"has_ai_artifacts":bool,"notes":"short critique"}',
  ].filter(Boolean).join('\n');

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: hero } },
            { type: 'image_url', image_url: { url: thumb } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`VLM API HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || '{}';
  return JSON.parse(content);
}

async function main() {
  const { values } = parseArgs({
    options: {
      dir: { type: 'string', default: 'public/blog/covers' },
      style: {
        type: 'string',
        default: 'Warm archival editorial illustration on cream paper (#faf7ef), ink (#241d16), brick red (#9f392e), deep teal (#215c4c), ochre; text-free bold geometric silhouette.',
      },
      'min-total': { type: 'string', default: '20' },
      'require-api': { type: 'boolean', default: false },
    },
  });

  const apiKey = (process.env.VLM_JUDGE_API_KEY || '').trim();
  const baseUrl = process.env.VLM_JUDGE_BASE_URL || 'https://api.openai.com/v1';
  const model = process.env.VLM_JUDGE_MODEL || 'gpt-4o';

  if (!apiKey) {
    const msg = 'No VLM_JUDGE_API_KEY configured; skipping VLM judge (deterministic pixel/thumbnail signal gates still apply).';
    if (values['require-api']) {
      console.error(`ERROR: ${msg}`);
      process.exit(2);
    }
    console.log(`[eval-visual-appeal] ${msg}`);
    return;
  }

  const targetDir = path.resolve(values.dir);
  const topicMap = discoverBlogCoverContext(process.cwd());
  const files = readdirSync(targetDir)
    .filter(f => /\.(webp|png|jpe?g)$/i.test(f))
    .sort();

  let failures = 0;
  for (const file of files) {
    const slug = file.replace(/\.[^.]+$/, '');
    const meta = topicMap.get(slug) || { title: slug, summary: '' };
    const judgment = await judgeOneVisual({
      apiKey,
      baseUrl,
      model,
      styleGuide: values.style,
      item: { file: path.join(targetDir, file), ...meta },
    });
    const check = evaluateVlmRubric(judgment, { minTotal: Number(values['min-total']) });
    const status = check.ok ? 'PASS' : 'FAIL';
    console.log(`[${status}] ${file} (${check.total}/25) scores=${JSON.stringify(judgment.scores)} notes=${judgment.notes || ''}`);
    if (!check.ok) {
      failures++;
      const detail = `${file}: ${check.problems.join('; ')}`;
      console.log(`::error title=VLM Visual Appeal Judge::${detail}`);
      console.error(`  -> ${detail}`);
    }
  }
  if (failures > 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
