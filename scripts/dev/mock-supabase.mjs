// Local stand-in for the news pipeline's Supabase REST API, for builds without
// production credentials. It serves deterministic synthetic rows and implements
// the PostgREST features this repository uses: select, eq/neq/gt/gte/lt/lte/in,
// multi-column order, offset/limit, and the hosted default cap of 1000 rows.
//
//   node scripts/dev/mock-supabase.mjs            # listens on 127.0.0.1:54399
//   SUPABASE_URL=http://127.0.0.1:54399 SUPABASE_BUILD_KEY=sb_publishable_mock npm run build
//
// MOCK_LATEST_DATE (YYYY-MM-DD) hides every row dated after it, which simulates
// the pipeline adding a new edition between two builds. MOCK_FEED_FILE (a JSON
// array of proc_feed_posts rows, e.g. exported from production) replaces the
// synthetic 动态 posts, to look at /feed with real text.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54399);
const MAX_ROWS = 1000;
// Keep relative feed dates stable across all mock builds in the same test run.
const FEED_END = Math.floor(Date.now() / 3_600_000) * 3_600_000;

function prng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function uuid(n) {
  const hex = n.toString(16).padStart(32, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildFixture() {
  const rand = prng(20261013);
  let next = 1;
  const id = () => uuid(next++);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  const dates = [];
  for (let date = '2025-12-20'; date <= '2026-02-20'; date = addDays(date, 1)) {
    if (date.endsWith('-25') || date.endsWith('-05')) continue; // missing editions
    dates.push(date);
  }

  const sources = ['GitHub', 'HackerNews', 'arXiv', 'RSS', 'Twitter'];
  const tagPool = ['Agent', 'LLM', 'RAG', '开源', '多模态', '推理', '工具'];
  const displayItems = [];
  const archives = [];
  const reused = [];
  for (const date of dates) {
    const rows = [];
    for (let rank = 1; rank <= 20; rank++) {
      // A few stories reappear on later days, as they do in production.
      const pid = rank === 20 && reused.length > 0 ? reused.shift() : `p-${date.replaceAll('-', '')}-${String(rank).padStart(2, '0')}`;
      const aha = Math.round((0.55 + rand() * 0.44) * 1000) / 1000;
      rows.push({
        id: id(),
        processed_item_id: pid,
        snapshot_date: date,
        source_name: pick(sources),
        content_type: 'snapshot',
        original_url: `https://example.com/${pid}`,
        author: null,
        processed_title: `${date} 精选 ${rank}：${pick(tagPool)} 进展 <${pid}> & 测试`,
        summary: `摘要 ${pid}，包含 "引号" 与 & 符号。`,
        category: pick(['AI', 'DEV', 'RESEARCH']),
        tags: [pick(tagPool), pick(tagPool), pick(tagPool)],
        keywords: null,
        aha_index: aha,
        expert_insight: `第一段观点 ${pid}\n第二段观点`,
        display_metrics: { items: [{ label: '⭐ Stars', value: String(Math.floor(rand() * 9000)) }] },
        raw_metrics: null,
        extra: null,
        rank,
        model: 'mock',
        created_at: `${date}T01:00:00Z`,
      });
    }
    displayItems.push(...rows);
    reused.push(rows[2].processed_item_id); // reappears as tomorrow's last story
    const score = rows.reduce((s, r) => s + r.aha_index, 0) / rows.length * 100;
    archives.push({
      snapshot_date: date,
      aha_score: Math.round(score * 10) / 10,
      aha_delta: '',
      item_count: rows.length,
      top_story_title: rows[0].processed_title,
      top_story_source: rows[0].source_name,
      top_tags: rows[0].tags,
      rarity_score: 0,
      timeliness_score: 0,
      impact_score: 0,
      percentile_90d: Math.round(rand() * 100),
      percentile_tier: pick(['p90_plus', 'p70_p90', 'below_p70']),
      sample_size_90d: 90,
      deal_picks: date === '2026-02-20' ? [
        { title: '学生可申请云服务额度', detail: '使用符合条件的学校邮箱注册，可获得 100 美元云服务额度。', source: '示例教育计划', url: 'https://example.org/student', ends: null },
        { title: '轻量应用服务器', detail: '个人或企业认证 · 2 核 4 GB · 试用 1 个月', source: '示例云服务', url: 'https://example.org/cloud', ends: '2026-03-01' },
        { title: '周末出行券', detail: '杭州 · 乘车前领券，每人限领 1 次。', source: '示例出行', url: 'https://example.org/travel', ends: '2026-02-22 18:00' },
      ] : null,
    });
  }

  const tracks = [
    { id: 't-agent', slug: 'agent', display_name: 'Agent', display_name_en: 'Agent', group_name: 'Apps', description: '', cover_color: '#000', display_order: 1, status: 'active' },
    { id: 't-infra', slug: 'infra', display_name: '基础设施', display_name_en: 'Infra', group_name: 'Infra', description: '', cover_color: '#000', display_order: 2, status: 'active' },
  ];

  const heatmap = [];
  for (let p = 1; p <= 30; p++) {
    const subjectId = id();
    const slug = p === 7 ? 'ComfyUI' : `project-${p}`;
    const track = p % 2 ? tracks[0] : tracks[1];
    for (const date of dates) {
      if (rand() > 0.35) continue;
      heatmap.push({
        id: '', subject_id: subjectId, subject_slug: slug, subject_name: `Project ${p}`, subject_type: 'project',
        track_id: track.id, track_name: track.display_name, track_group: track.group_name, snapshot_date: date,
        score_100: Math.round(rand() * 1000) / 10, role: 'primary', source_name: pick(sources), tags: [pick(tagPool)],
        summary: `Project ${p} summary`, first_seen_at: `${dates[0]}T00:00:00Z`, last_seen_at: `${dates.at(-1)}T00:00:00Z`,
        mention_count: 3, related_data: null,
      });
    }
  }
  heatmap.forEach((row) => { row.id = id(); });

  const subjects = [];
  const stats = [];
  const mentions = [];
  const insights = [];
  const rawItems = [];
  const sectionsBySlug = ['model', 'company', 'person', 'product'];
  for (let s = 1; s <= 26; s++) {
    const subjectId = id();
    const visible = s !== 26;
    subjects.push({
      id: subjectId, // Production slugs look like company:xiaomi.
      slug: s % 2 ? `${sectionsBySlug[s % 4]}:subject-${s}` : `subject-${s}`, type: sectionsBySlug[s % 4], display_name: `专题 ${s}`,
      aliases: [`S${s}`, `Alias ${s}`], description: `专题 ${s} 描述`, definition: s % 3 ? `专题 ${s} 定义 & "说明"` : null,
      homepage_url: s % 2 ? `https://example.com/subject-${s}` : null, metadata: null,
      first_seen_at: `${dates[0]}T00:00:00Z`, last_seen_at: `${dates.at(-s % 10 - 1)}T00:00:00Z`, mention_count: 60,
      status: 'active', directory_visible: visible, section_slug: sectionsBySlug[s % 4], curation_priority: s % 5, created_by: null,
    });
    stats.push({ subject_id: subjectId, mention_count: 60, first_seen_at: `${dates[0]}T00:00:00Z`, last_seen_at: `${dates.at(-1)}T00:00:00Z`, item_count: 60 });
    for (let m = 0; m < 60; m++) {
      const item = displayItems[Math.floor(rand() * displayItems.length)];
      const raw = m % 7 === 0;
      const itemId = raw ? id() : item.processed_item_id;
      if (raw) rawItems.push({ id: itemId, snapshot_date: item.snapshot_date, sub_source_type: 'rss', title: `Raw ${itemId}`, content: 'raw content', url: 'https://example.com/raw' });
      mentions.push({
        subject_id: subjectId, item_id: itemId, snapshot_date: item.snapshot_date, source_name: item.source_name,
        score: item.aha_index, context: `context ${m}`, created_at: `${item.snapshot_date}T0${m % 10}:00:00Z`,
        detected_by: 'mock', confidence: 0.9, evidence: m % 11 === 0 ? { external: true, title: `外部 ${m}` } : {},
      });
    }
    insights.push({
      id: id(), subject_id: subjectId, snapshot_date: dates.at(-1), module_type: 'highlight', insight_key: `k${s}`,
      title: `要点 ${s}`, summary: `要点摘要 ${s}`, analysis: s % 2 ? `分析 ${s}` : null, event_date: dates.at(-2),
      comparison_subject_ids: [], dimensions_json: null, importance_score: 0.5, confidence: 0.8,
      evidence_item_ids: ['a', 'b'], evidence_refs_json: null, related_subject_ids: [], generated_by: 'mock',
      generator_version: '1', status: 'published', published_at: `${dates.at(-1)}T00:00:00Z`,
    });
  }

  const hoursAgo = (h) => new Date(FEED_END - h * 3600_000).toISOString();
  const media = (name, type = 'photo', width = 1200, height = 800) => ({ type, url: `https://www.amazingindex.com/media/x/mock-${name}.jpg`, width, height });
  const avatar = (handle) => `https://www.amazingindex.com/media/x/avatars/mock-${handle}.jpg`;
  const feedPosts = [
    ['sama', 'Sam Altman', 0.5, 'Shipping a new model today. Details: https://openai.com/index/mock-launch and thanks @gdb!', '今天发布新模型。详情：https://openai.com/index/mock-launch，感谢 @gdb！', [media('sama-1')]],
    ['karpathy', 'Andrej Karpathy', 2, '1/ A long thread on tokenizers.\n\nFirst, bytes are not characters <b>&</b> that matters.\n\n2/ Second part of the thread.', '1/ 关于分词器的长帖。\n\n首先，字节不是字符 <b>&</b> 这很重要。\n\n2/ 帖子的第二部分。', [media('karpathy-1'), media('karpathy-2')]],
    ['sama', 'Sam Altman', 5, 'Good morning.', '早上好。', []],
    ['svpino', 'Santiago', 7, 'A video walkthrough of building an agent.', '一段搭建智能体的视频讲解。', [media('svpino-1', 'video', 1280, 720)]],
    ['kaifulee', '李开复', 9, '今天聊聊大模型的推理成本 https://example.com/cost', '', []],
    ['noavatar', 'No Avatar', 12, 'Posting without a profile picture.', '没有头像的博主。', []],
    ['ylecun', 'Yann LeCun', 30, 'An older post updated an hour ago.', '旧帖刚刚更新。', [], 1],
    ['cLeMeNtDeLaNgUe', 'Clem', 1, 'A post by an excluded feed author.', '', []],
  ];
  const procFeedPosts = feedPosts.map(([handle, name, h, text, zh, list, updatedHours = h], i) => ({
    id: `feed-${String(i + 1).padStart(2, '0')}`,
    raw_item_ids: [`feed-${i + 1}`],
    author: handle,
    display_name: name,
    avatar_url: handle === 'noavatar' ? null : avatar(handle),
    published_at: hoursAgo(h + 0.1),
    updated_at: hoursAgo(updatedHours),
    url: `https://x.com/${handle}/status/${1000 + i}`,
    text_original: text,
    text_zh: zh,
    prompt_version: 2,
    media: list,
    content_hash: `h${i}`,
    prompt_version: 2,
  }));

  // 人物: one written person, one with identity only, one draft (never read
  // by the build). Fixed dates, so repeated builds render the same pages.
  const day = dates.at(-1);
  const person = (slug, name, handle, group, role, extra = {}) => ({
    id: id(), slug, name, name_zh: null, x_handle: handle, person_group: group, role, tier: null,
    take_text: null, take_updated_at: null, status: 'published', former_subjects: [],
    avatar_url: null, github_handle: null, nickname: null,
    added_at: dates[0], updated_at: `${day}T00:00:00Z`, ...extra,
  });
  const src = (title) => [{ title, url: `https://example.com/${encodeURIComponent(title)}` }];
  const people = [
    person('sam-altman', 'Sam Altman', 'sama', '掌舵人', 'OpenAI CEO', {
      name_zh: '萨姆·奥尔特曼', tier: '值得关注', take_text: '总在对的时候把东西推出去。', take_updated_at: day,
      former_subjects: ['person:sam'], avatar_url: 'https://www.amazingindex.com/media/people/avatars/mock-sam-altman.jpg',
      nickname: 'ChatGPT 之父', featured_rank: 2,
    }),
    person('santiago', 'Santiago', 'svpino', '布道者', '机器学习工程博主', { nickname: '机器学习科普博主' }),
    person('andrej-karpathy', 'Andrej Karpathy', 'karpathy', '布道者', 'Eureka Labs', { status: 'draft', take_text: '草稿' }),
  ];
  const personProfiles = [{
    person_id: people[0].id, born: '1985', fields: ['大模型'], updated_at: `${day}T00:00:00Z`,
    events: [
      { date: '2015.12', type: '转折', title: '创立 OpenAI', body: '非营利。', sources: src('intro') },
      { date: '2023.11', type: '低谷', title: '被解雇，5 天后回归', body: '董事会改组。', pinned: true,
        steps: [{ date: '11.17', text: '解雇' }, { date: '11.22', text: '回归' }],
        sides: [{ who: '董事会', text: '不够坦诚。' }, { who: '员工', text: '要求董事会辞职。' }], reading: '控制权在人心。', sources: src('board') },
      { date: '2024.05', type: '争议', title: 'Sky 语音', body: '暂停。', sides: [{ who: 'A', text: 'a' }, { who: 'B', text: 'b' }], sources: src('sky') },
    ],
    record: [{ period: '2014–2019', text: 'YC 总裁' }],
    labels: [{ text: 'ChatGPT 之父', by: '媒体' }],
    stances: [{ left: '开源', right: '闭源', position: 70, was: 40, note: '立场在变。', others: [{ name: 'Yann LeCun', initial: 'L', position: 10 }], source: src('stance')[0] }],
    compare: [{ name: 'Santiago', slug: 'santiago', why: '对照。' }, { name: 'Karpathy', slug: 'andrej-karpathy', why: '草稿，不链接。' }],
  }];

  const blogCoverMedia = '22222222-2222-4222-8222-222222222222.png';
  const draftOnlyMedia = '33333333-3333-4333-8333-333333333333.png';
  const blogPosts = [
    {
      id: '00000000-0000-4000-8000-000000000001',
      slug: '2026/fun-websites-treasure-map',
      revision: 2,
      draft: null,
      published: {
        title: '让日报读起来更轻松',
        summary: '把信息流整理成案头纸报。',
        tags: ['AI', '随笔'],
        slug: 'fun-websites-treasure-map',
        doc: {
          type: 'doc',
          content: [
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '为什么要静态化' }] },
            { type: 'paragraph', content: [{ type: 'text', text: '静态生成让搜索引擎和读者都能首屏直出看到完整内容。' }] },
            { type: 'blogMedia', attrs: { mediaId: blogCoverMedia, width: 85, alt: '封面示意图' } },
            {
              type: 'blogDiagram',
              attrs: {
                engine: 'excalidraw',
                data: '{"elements":[{"id":"1","type":"rectangle"}]}',
                svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><rect width="120" height="60" fill="#faf7ef"/><text x="12" y="34">SSG</text></svg>',
                width: 90,
                caption: '架构示意',
              },
            },
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '推荐工具' }] },
            {
              type: 'blogBookmark',
              attrs: {
                url: 'https://neal.fun/',
                title: 'neal.fun',
                description: '让人上瘾的奇怪互动实验',
                tip: '先试 The Deep Sea',
                tags: '脑洞, 无需登录',
                addedAt: '2026.12',
                status: 'active',
              },
            },
          ],
        },
      },
      published_at: '2026-02-18T04:00:00Z',
      published_updated_at: '2026-02-18T04:00:00Z',
      updated_at: '2026-02-18T04:00:00Z',
    },
    {
      id: '00000000-0000-4000-8000-000000000002',
      slug: '2026/weekend-walk',
      revision: 1,
      draft: null,
      published: {
        title: '一次周末散步',
        summary: '',
        tags: [],
        slug: 'weekend-walk',
        doc: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: '沿着西湖走了一圈。' }] }],
        },
      },
      published_at: '2026-02-15T04:00:00Z',
      published_updated_at: '2026-02-15T04:00:00Z',
      updated_at: '2026-02-15T04:00:00Z',
    },
    {
      id: '00000000-0000-4000-8000-000000000000',
      slug: '2026/v1-notes',
      revision: 1,
      draft: null,
      published: {
        title: '写给第一版的笔记',
        summary: '',
        tags: ['随笔'],
        slug: 'v1-notes',
        doc: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: '记录第一版上线的思考。' }] }],
        },
      },
      published_at: '2026-02-10T04:00:00Z',
      published_updated_at: '2026-02-10T04:00:00Z',
      updated_at: '2026-02-10T04:00:00Z',
    },
    {
      id: '00000000-0000-4000-8000-000000000099',
      slug: null,
      revision: 1,
      draft: {
        title: '未发布草稿绝不能泄露',
        summary: '草稿摘要',
        tags: ['草稿'],
        slug: 'secret-draft',
        doc: {
          type: 'doc',
          content: [{ type: 'blogMedia', attrs: { mediaId: draftOnlyMedia, width: 100, alt: '私有草稿图' } }],
        },
      },
      published: null,
      published_at: null,
      published_updated_at: null,
      updated_at: '2026-02-18T05:00:00Z',
    },
  ];

  return {
    blog_posts: blogPosts,
    proc_feed_posts: procFeedPosts,
    octp_feed_creators: [
      { creator_key: 'x-clementdelangue', platform: 'x', account: 'clementdelangue', name: 'ClementDelangue', category: 'auto', tag: '', visible: false, followers_count: null },
      { creator_key: 'yuri-yasui', platform: 'ameba', account: 'yuriyasui', name: '安井友梨', category: 'fitness', tag: '', visible: false, followers_count: null },
    ],
    people,
    person_profiles: personProfiles,
    // What the build reads now: the Aliyun sync job's snapshots of the same people.
    // Lei Jun is a real person_public() payload with a life grid (主线 / 状态, tests/fixtures).
    people_snapshots: [
      ...people.filter((p) => p.status === 'published')
        .map((p) => snapshotFromRows(p, personProfiles.find((x) => x.person_id === p.id), people)),
      JSON.parse(readFileSync(new URL('../../tests/fixtures/people-lei-jun.json', import.meta.url), 'utf8')),
    ],
    people_sync_status: [{ id: 1, last_push_at: `${day}T00:00:00Z`, last_pull_at: new Date().toISOString(), last_result: null }],
    people_outbox: [],
    display_items: displayItems,
    published_display_items: displayItems,
    published_edition_items: displayItems,
    daily_release_guard: [{kind:'schema',value:'1'}],
    daily_archives: archives,
    tracks,
    project_heatmap_data: heatmap,
    subjects,
    subject_stats: stats,
    subject_mentions: mentions,
    subject_insights: insights,
    octp_snapshot_raw_items: rawItems,
  };
}

// The Aliyun person_public() payload for one fixture person: the inverse of
// src/lib/people-snapshots.ts, so the mock serves what the sync job would.
const VALENCE = { 转折: 'turn', 争议: 'dispute', 低谷: 'down', 高光: 'up' };
function isoOf(date) {
  const [y, m, d] = String(date).split('.');
  return { date: `${y}-${m ?? '01'}-${d ?? '01'}`, prec: d ? 'day' : m ? 'month' : 'year' };
}
export function snapshotFromRows(person, profile, everyone = []) {
  const published = (slug) => everyone.some((p) => p.slug === slug && p.status === 'published');
  const born = profile?.born ? String(profile.born).split(' · ') : [];
  const birth = born[0] ? isoOf(born[0]) : null;
  const src = (s) => ({ title: s.title, url: s.url, outlet: null, published_at: null, pub_prec: 'day', kind: 'report', lang: 'zh', excerpt: null, quote: null, phase: null, snapshot: null });
  const payload = {
    person: {
      slug: person.slug, name: person.name, name_zh: person.name_zh, nickname: person.nickname ?? null,
      avatar_url: person.avatar_url ?? null, birth_date: birth?.date ?? null, birth_prec: birth?.prec ?? null,
      birth_place: born[1] ?? null, death_date: null, death_prec: null, person_group: person.person_group,
      role: person.role, tier: person.tier, fields: profile?.fields ?? [], take_text: person.take_text,
      take_updated_at: person.take_updated_at, x_handle: person.x_handle, github_handle: person.github_handle ?? null,
      former_subjects: person.former_subjects ?? [], added_at: person.added_at, featured_rank: person.featured_rank ?? null,
      updated_at: [person.updated_at, profile?.updated_at].filter(Boolean).sort().at(-1), sources: [],
    },
    dimensions: [], states: [], arcs: [], wealth: [],
    events: (profile?.events ?? []).map((e, i) => ({
      short_id: `e${i}`, ...(({ date, prec }) => ({ date, prec }))(isoOf(e.date)), is_approx: false,
      title: e.title, valence: VALENCE[e.type], importance: e.pinned ? 3 : 2, place: null,
      then_text: e.body, later_text: null, commentary: e.reading ?? null,
      sides: e.sides ?? null, steps: e.steps ?? null, pinned: Boolean(e.pinned),
      my_role: 'protagonist', people: [], links: [], sources: (e.sources ?? []).map(src),
    })),
    achievements: (profile?.record ?? []).map((r) => ({ period: r.period, text: r.text, note: r.note ?? null, sources: [] })),
    labels: (profile?.labels ?? []).map((l) => ({ text: l.text, given_by: l.by, sources: l.url ? [src({ title: l.text, url: l.url })] : [] })),
    stances: (profile?.stances ?? []).map((s) => ({
      axis: { slug: `${s.left}-${s.right}`, left: s.left, right: s.right }, position: s.position,
      previous_position: s.was ?? null, note: s.note,
      others: (s.others ?? []).map((o) => ({ slug: null, name: o.name, name_zh: null, position: o.position })),
      sources: s.source ? [src(s.source)] : [],
    })),
    comparisons: (profile?.compare ?? []).map((c) => ({ slug: c.slug && published(c.slug) ? c.slug : null, name: c.name, why: c.why, sources: [] })),
    generated_at: person.updated_at,
  };
  return { person_id: person.id, slug: person.slug, payload, synced_at: person.updated_at };
}

function parseValue(raw) {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  return raw;
}

function parseInList(raw) {
  const inner = raw.replace(/^\(/, '').replace(/\)$/, '');
  const values = [];
  let current = '';
  let quoted = false;
  for (const ch of inner) {
    if (ch === '"') { quoted = !quoted; continue; }
    if (ch === ',' && !quoted) { values.push(current); current = ''; continue; }
    current += ch;
  }
  if (current || inner.length) values.push(current);
  return values.map(parseValue);
}

function compare(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return a < b ? -1 : 1;
}

function matches(row, column, expression) {
  const dot = expression.indexOf('.');
  const op = expression.slice(0, dot);
  const raw = expression.slice(dot + 1);
  const value = row[column];
  switch (op) {
    case 'not': return !matches(row, column, raw);
    case 'like':
    case 'ilike': {
      const parts = raw.split(/[%*]/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      return new RegExp('^' + parts.join('.*') + '$', op === 'ilike' ? 'i' : '').test(String(value));
    }
    case 'eq': return String(value) === String(parseValue(raw));
    case 'neq': return String(value) !== String(parseValue(raw));
    case 'gt': return compare(value, raw) > 0;
    case 'gte': return compare(value, raw) >= 0;
    case 'lt': return compare(value, raw) < 0;
    case 'lte': return compare(value, raw) <= 0;
    case 'in': return parseInList(raw).map(String).includes(String(value));
    case 'is': return raw === 'null' ? value === null || value === undefined : String(value) === raw;
    default: throw new Error(`Unsupported filter ${op}`);
  }
}

export function queryRows(rows, params) {
  let result = [...rows];
  for (const [key, expression] of params) {
    if (['select', 'order', 'offset', 'limit'].includes(key)) continue;
    result = result.filter((row) => matches(row, key, expression));
  }
  const order = params.get('order');
  if (order) {
    const keys = order.split(',').map((part) => {
      const [column, direction = 'asc', nulls] = part.split('.');
      return { column, desc: direction === 'desc', nullsFirst: nulls === 'nullsfirst' };
    });
    result.sort((a, b) => {
      for (const { column, desc, nullsFirst } of keys) {
        const av = a[column];
        const bv = b[column];
        const aNull = av === null || av === undefined;
        const bNull = bv === null || bv === undefined;
        if (aNull || bNull) {
          if (aNull && bNull) continue;
          return (aNull ? -1 : 1) * (nullsFirst ? 1 : -1);
        }
        const diff = compare(av, bv);
        if (diff !== 0) return desc ? -diff : diff;
      }
      return 0;
    });
  }
  const offset = Number(params.get('offset') || 0);
  const limit = Math.min(Number(params.get('limit') || MAX_ROWS), MAX_ROWS);
  result = result.slice(offset, offset + limit);
  const select = (params.get('select') || '*').split(',').map((c) => c.trim()).filter(Boolean);
  // Like PostgREST: selecting a column the table does not have is an error.
  const known = rows.length > 0 ? new Set(Object.keys(rows[0])) : null;
  const unknown = known ? select.filter((c) => c !== '*' && !known.has(c)) : [];
  if (unknown.length > 0) throw Object.assign(new Error(`column ${unknown[0]} does not exist`), { code: '42703' });
  if (!select.includes('*')) {
    result = result.map((row) => Object.fromEntries(select.map((column) => [column, row[column] ?? null])));
  }
  return result;
}

function visibleTables(fixture, latestDate) {
  if (!latestDate) return fixture;
  return Object.fromEntries(Object.entries(fixture).map(([table, rows]) => [
    table,
    rows.filter((row) => {
      const d = row.snapshot_date || row.report_date;
      return !d || d <= latestDate;
    }),
  ]));
}

export function buildMockTopicReports(reportDate = '2026-02-20') {
  return [
    {
      report_date: reportDate,
      topic_id: 'saas_opportunity',
      topic_order: 1,
      topic_title: '命题一 · GitHub 开源项目 SaaS 化机会',
      topic_subtitle: '从每日热门开源仓库中筛选具备托管省心税、国内本土化套利、AI 降维重构与 Agent 基建潜力的商业标的',
      stats_summary: {
        total_scanned: 58,
        dedup_skipped: 15,
        rule_filtered: 29,
        triage_filtered: 7,
        deep_evaluated: 7,
        featured_count: 2,
        watchlist_count: 2,
      },
      featured_blueprints: [
        {
          repo_key: 'documenso/documenso',
          repo_full_name: 'documenso/documenso',
          html_url: 'https://github.com/documenso/documenso',
          homepage_url: 'https://documenso.com',
          stars_count: 9200,
          stars_delta_24h: 340,
          primary_language: 'TypeScript',
          license_spdx: 'MIT',
          license_tier: 'GREEN',
          grade: 'S',
          final_score: 91,
          primary_playbook: 'CHINA_ARBITRAGE',
          primary_playbook_label: '出海反哺 · 国内版 SaaS',
          secondary_playbooks: ['AI_REBUILD'],
          secondary_playbook_labels: ['AI 化重构 · 降维自动驾驶'],
          domain_tags: ['跨境电子签章', '外贸合规'],
          one_line_commercial_pitch: '面向出海与跨境外贸团队的中英双语 AI 合同风险审查与轻量电子签章 SaaS',
          external_facts_verified: {
            has_official_saas: true,
            official_pricing_anchor: 'Individual $24/mo · Teams $49/mo',
            pricing_probe_url: 'https://documenso.com/pricing',
            china_giant_free_monopoly: false,
            china_market_status: '国内传统电子签侧重境内重商务销售，跨境轻量外贸中英签署与飞书审批打通存在空白',
            compliance_risk_notes: '主打跨境外贸业务合同流转，境内法定效力场景需对接持牌 CA 通道',
          },
          target_buyer_persona: '中小型跨境电商、外贸 SOHO 与出海 SaaS 商务团队',
          why_they_pay: '免去证书签发与海外邮件送达运维，支持微信/支付宝订阅开票并内置双语合同 AI 审阅。',
          must_build_cloud_features: [
            '国内加速节点 + 微信/支付宝订阅与增值税电子专票体系',
            '基于国产大模型的中英外贸合同条款风险一键标红 Copilot',
            '飞书 / 企业微信审批通过后自动发送外贸签署链接闭环',
          ],
          pricing_strategy: '免费版每月 3 份带品牌水印；专业版 99 元/月；AI 合同深审按 Credits 点数包计费。',
          gtm_cold_start: '跨境卖家社群上线「免费外贸英文合同 AI 避坑体检」小工具获客转化。',
          fatal_risks_and_pitfalls: '需锁定 MIT 分支提交并替换全部原品牌商标，明确界定跨境商务适用边界。',
        },
        {
          repo_key: 'firecrawl/firecrawl',
          repo_full_name: 'firecrawl/firecrawl',
          html_url: 'https://github.com/firecrawl/firecrawl',
          homepage_url: 'https://www.firecrawl.dev',
          stars_count: 24500,
          stars_delta_24h: 510,
          primary_language: 'TypeScript',
          license_spdx: 'AGPL-3.0',
          license_tier: 'YELLOW_STRICT',
          grade: 'A',
          final_score: 79,
          primary_playbook: 'AGENT_INFRA',
          primary_playbook_label: 'Agent 基建 · 云端 MCP/API',
          secondary_playbooks: [],
          secondary_playbook_labels: [],
          domain_tags: ['网页抓取MCP', 'Agent基建'],
          one_line_commercial_pitch: '面向国内 AI Agent 开发者的免海外卡高并发动态网页清洗与标准 MCP 云服务',
          external_facts_verified: {
            has_official_saas: true,
            official_pricing_anchor: 'Hobby $16/mo · Standard $83/mo',
            pricing_probe_url: 'https://www.firecrawl.dev/pricing',
            china_giant_free_monopoly: false,
            china_market_status: '国内开发者绑美元卡不便且自建无头浏览器集群代理池运维极重',
            compliance_risk_notes: '严格遵守 robots.txt 与公开网页边界，禁止用于非公开或个人隐私数据采集',
          },
          target_buyer_persona: 'AI Agent 独立开发者、企业知识库 RAG 团队',
          why_they_pay: '自维护 Playwright 渲染集群与反爬代理池成本远高于按次 API 调用费。',
          must_build_cloud_features: [
            '标准 MCP Server 与兼容 SDK 一键接入 + 支付宝/微信按量充值',
            '无头浏览器弹性沙箱池与 Markdown 干净正文结构化缓存',
          ],
          pricing_strategy: '注册赠 500 Credits，按成功解析页数阶梯计费，严控并发防算力薅穿。',
          gtm_cold_start: '发布 Cursor / Claude Desktop 即插即用国内高速 MCP 插件包引流。',
          fatal_risks_and_pitfalls: 'AGPL-3.0 协议要求网络服务端若修改核心引擎需同步开源修改部分。',
        },
      ],
      watchlist_items: [
        {
          repo_full_name: 'n8n-io/n8n',
          html_url: 'https://github.com/n8n-io/n8n',
          homepage_url: 'https://n8n.io',
          stars_count: 58000,
          stars_delta_24h: 290,
          license_spdx: 'NOASSERTION',
          license_tier: 'RED_RESTRICTED',
          grade: 'B',
          final_score: 71,
          primary_playbook: 'AI_REBUILD',
          primary_playbook_label: 'AI 化重构 · 降维自动驾驶',
          domain_tags: ['工作流自动化'],
          highlight: '对话直接生成自动化工作流需求极强，海外 Cloud 定价 €24/月起',
          blocker: 'Sustainable Use 协议禁止直接托管售卖，仅可独立重写垂直场景',
        },
        {
          repo_full_name: 'plausible/analytics',
          html_url: 'https://github.com/plausible/analytics',
          homepage_url: 'https://plausible.io',
          stars_count: 21200,
          stars_delta_24h: 85,
          license_spdx: 'AGPL-3.0',
          license_tier: 'YELLOW_STRICT',
          grade: 'B',
          final_score: 66,
          primary_playbook: 'CLASSIC_CLOUD',
          primary_playbook_label: '经典平替 · 一键托管云',
          domain_tags: ['轻量网站统计'],
          highlight: 'ClickHouse 自部署内存开销大，独立站长有轻量托管需求',
          blocker: 'AGPL 传染协议 + 国内百度/腾讯免费统计挤压低端市场',
        },
      ],
      cluster_signals: [
        {
          track_name: '网页抓取MCP',
          repo_count: 3,
          avg_score: 76.3,
          dominant_playbook: 'AGENT_INFRA',
          dominant_playbook_label: 'Agent 基建 · 云端 MCP/API',
          signal_summary: '近 7 日在「网页抓取MCP」方向连续涌现 3 个商业潜力达标开源项目（均分 76.3），底层开源供给已跨过可用阈值，适合围绕「Agent 基建 · 云端 MCP/API」整合切入。',
          sample_repos: [
            { repo_full_name: 'firecrawl/firecrawl', html_url: 'https://github.com/firecrawl/firecrawl', final_score: 79, grade: 'A', primary_playbook: 'AGENT_INFRA', pitch: '动态网页清洗 MCP' },
            { repo_full_name: 'browserbase/stagehand', html_url: 'https://github.com/browserbase/stagehand', final_score: 77, grade: 'A', primary_playbook: 'AGENT_INFRA', pitch: 'AI 浏览器操作框架' },
            { repo_full_name: 'unclecode/crawl4ai', html_url: 'https://github.com/unclecode/crawl4ai', final_score: 73, grade: 'A', primary_playbook: 'AGENT_INFRA', pitch: 'LLM 友好异步爬虫' },
          ],
        },
      ],
      updated_at: `${reportDate}T02:00:00Z`,
    },
  ];
}

export function startMockSupabase({ port = PORT, latestDate = process.env.MOCK_LATEST_DATE, fixture = buildFixture() } = {}) {
  if (process.env.MOCK_TOPIC_REPORTS === '1' && !fixture.published_daily_topic_reports) {
    fixture = { ...fixture, published_daily_topic_reports: buildMockTopicReports(latestDate || '2026-02-20') };
  }
  const tables = visibleTables(fixture, latestDate);
  if (process.env.MOCK_FEED_FILE) tables.proc_feed_posts = JSON.parse(readFileSync(process.env.MOCK_FEED_FILE, 'utf8'));
  // 1x1 transparent PNG for mock blog-media downloads.
  const MOCK_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2d8AAAAASUVORK5CYII=',
    'base64',
  );
  // Per-table request, row and byte counts since the last GET /__stats?reset=1.
  let stats = {};
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/__stats') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(stats));
      if (url.searchParams.get('reset')) stats = {};
      return;
    }
    const storageMatch = url.pathname.match(/^\/storage\/v1\/object\/(?:authenticated\/)?blog-media\/([0-9a-f-]+\/[0-9a-f-]+\.[a-z0-9]+)$/i);
    if (storageMatch && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(MOCK_PNG);
      return;
    }
    const match = url.pathname.match(/^\/rest\/v1\/([a-z_0-9]+)$/);
    res.setHeader('Content-Type', 'application/json');
    if (!match || req.method !== 'GET') {
      res.writeHead(404).end(JSON.stringify({ code: 'PGRST000', message: 'Not found' }));
      return;
    }
    const rows = tables[match[1]];
    if (!rows) {
      res.writeHead(404).end(JSON.stringify({ code: 'PGRST205', message: `Could not find the table 'public.${match[1]}' in the schema cache` }));
      return;
    }
    try {
      const body = JSON.stringify(queryRows(rows, url.searchParams));
      const entry = (stats[match[1]] ||= { requests: 0, rows: 0, bytes: 0 });
      entry.requests += 1;
      entry.rows += JSON.parse(body).length;
      entry.bytes += Buffer.byteLength(body);
      res.writeHead(200).end(body);
    } catch (error) {
      res.writeHead(400).end(JSON.stringify({ code: error.code || 'PGRST100', message: error.message }));
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await startMockSupabase();
  console.log(`[mock-supabase] listening on http://127.0.0.1:${PORT}${process.env.MOCK_LATEST_DATE ? ` latest=${process.env.MOCK_LATEST_DATE}` : ''}`);
}
