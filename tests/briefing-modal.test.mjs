import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBriefingModalItem,
  resolveModalExternalSource,
  serializeJsonForScript,
} from '../src/lib/briefing-modal.ts';

function makeBaseItem(overrides = {}) {
  return {
    id: 'row-1',
    processed_item_id: 'item-001',
    snapshot_date: '2026-12-29',
    source_name: 'GitHub Search',
    content_type: 'repo',
    title: 'acme/local-agent',
    original_url: 'https://github.com/acme/local-agent',
    author: 'acme',
    processed_title: '纯本地离线 Rust Agent 运行时',
    summary: '基于 Rust 的单文件离线 Agent 运行时，内存占用低于 45MB。',
    category: 'tech',
    tags: ['Agent', 'Rust', '本地推理'],
    keywords: ['rust', 'agent'],
    aha_index: 0.86,
    expert_insight: '相比 Python 框架省去虚拟环境配置。\n适合桌面内嵌 Agent 场景。',
    display_metrics: { items: [{ label: '⭐ Stars', value: '3.2k' }] },
    raw_metrics: { stars: 3200, forks: 210, language: 'Rust' },
    extra: {},
    rank: 1,
    model: 'deepseek-flash',
    created_at: '2026-12-29T00:00:00Z',
    ...overrides,
  };
}

test('resolveModalExternalSource enforces Plan B external link allowlist', () => {
  // Open-source repositories and developer product launches keep subtle source link
  assert.deepEqual(
    resolveModalExternalSource({
      source_name: 'GitHub Trending',
      content_type: 'repo',
      original_url: 'https://github.com/acme/local-agent',
    }),
    { url: 'https://github.com/acme/local-agent', label: 'GitHub 仓库', kind: 'repo' },
  );

  // Show HN pointing directly to a GitHub repository is allowed as a GitHub repo
  assert.deepEqual(
    resolveModalExternalSource({
      source_name: 'HackerNews',
      content_type: 'article',
      original_url: 'https://github.com/acme/show-hn-tool',
    }),
    { url: 'https://github.com/acme/show-hn-tool', label: 'GitHub 仓库', kind: 'repo' },
  );

  // Non-repo GitHub pages (blog/trending) are not treated as repositories
  assert.equal(
    resolveModalExternalSource({
      source_name: 'HackerNews',
      content_type: 'article',
      original_url: 'https://github.com/blog/engineering-update',
    }),
    null,
  );

  // Developer product directories keep subtle product homepage link
  for (const source_name of ['Product Hunt', 'DevHunt', 'TrustMRR']) {
    const res = resolveModalExternalSource({
      source_name,
      content_type: 'article',
      original_url: 'https://acme-devtool.dev',
    });
    assert.deepEqual(res, { url: 'https://acme-devtool.dev', label: '产品主页', kind: 'tool' });
  }

  // Community discussions, news, articles, and social digests stay 100% closed-loop (null)
  for (const closedCase of [
    { source_name: 'V2EX', content_type: 'v2ex_hot', original_url: 'https://www.v2ex.com/t/123456' },
    { source_name: 'LINUX DO', content_type: 'linuxdo_hot', original_url: 'https://linux.do/t/topic/999' },
    { source_name: 'HackerNews', content_type: 'news', original_url: 'https://news.ycombinator.com/item?id=42' },
    { source_name: 'HackerNews', content_type: 'article', original_url: 'https://engineering.example.com/post' },
    { source_name: '奇客Solidot', content_type: 'article', original_url: 'https://www.solidot.org/story?sid=80000' },
    { source_name: 'Twitter', content_type: 'tweet_digest', original_url: 'https://x.com/karpathy/status/1' },
    { source_name: 'Product Hunt', content_type: 'product_hunt', original_url: 'javascript:alert(1)' },
  ]) {
    assert.equal(resolveModalExternalSource(closedCase), null, `expected null for ${closedCase.source_name}`);
  }
});

test('buildBriefingModalItem renders content_digest, ecosystem, and community layers', () => {
  const item = makeBaseItem({
    extra: {
      repo_full_name: 'acme/local-agent',
      enrichment: {
        maturity: 'beta',
        ecosystem_position: '嵌入式轻量 Agent 运行时',
        unique_value: '零 Python 依赖单二进制分发',
        competitors: [{ name: 'langchain-ai/langgraph', stars: 11200, comparison: 'LangGraph 偏云端编排' }],
        sentiment: 'positive',
        comment_count: 38,
        core_debate: 'WASM 插件沙箱与原生扩展的性能取舍',
        alternatives: ['rig-core', 'AutoGen'],
        content_digest: {
          source_fidelity: 'full',
          overview: '该项目用 Rust 实现了基于状态机的本地 Agent 运行时，内置 SQLite 向量检索与 MCP 协议客户端。\n支持 macOS 与 Linux 单文件启动，冷启动耗时 18ms。',
          key_points: [
            '单二进制体积 14MB，空闲内存低于 45MB',
            '原生支持 MCP stdio 与 SSE 工具调用协议',
            '内置混合检索（FTS5 + 余弦向量）无需外接数据库',
          ],
          community_summary: '评论区开发者实测 M2 Air 上吞吐稳定，建议补充 Windows 命名管道支持。',
          reply_highlights: [{ author: 'rustacean', point: '实测连接本地 llama.cpp 延迟比 Python 方案低 30%。' }],
        },
      },
    },
  });

  const modal = buildBriefingModalItem(item, 0);
  assert.equal(modal.numLabel, 'NO. 001');
  assert.equal(modal.subtitle, 'acme/local-agent');
  assert.equal(modal.digest.label, '项目与 README 核心还原');
  assert.equal(modal.digest.overviewParagraphs.length, 2);
  assert.equal(modal.digest.keyPoints.length, 3);
  assert.equal(modal.editorial?.ecosystem?.maturityLabel, 'Beta');
  assert.equal(modal.editorial?.ecosystem?.competitors[0].name, 'langchain-ai/langgraph');
  assert.equal(modal.community?.sentimentLabel, '整体偏正面');
  assert.equal(modal.community?.highlights[0].author, 'rustacean');
  assert.deepEqual(modal.externalSource, {
    url: 'https://github.com/acme/local-agent',
    label: 'GitHub 仓库',
    kind: 'repo',
  });
});

test('buildBriefingModalItem handles V2EX in-site reconstruction and fallback items cleanly', () => {
  const v2exItem = makeBaseItem({
    source_name: 'V2EX',
    content_type: 'v2ex_hot',
    original_url: 'https://www.v2ex.com/t/1265000',
    processed_title: '独立开发者分享自建推理网关踩坑记',
    extra: {
      enrichment: {
        v2ex_digest: {
          original_title: '分享一下自建多模型网关半年来的踩坑数据',
          author: 'dev_op',
          node: '程序员',
          reply_count: 64,
          post_summary: '楼主汇总了半年内自建推理网关的可用性与限流策略。',
          post_highlights: ['使用令牌桶按租户隔离突发并发', '上游超时统一收敛到 25s 并自动切流'],
          post_content: '原帖第一段正文。\n原帖第二段正文。',
          subtles: ['附言补充了 Prometheus 监控面板配置。'],
          discussion_summary: '回帖集中讨论了流式 SSE 断连重试与计费对账。',
          reply_highlights: [{ author: 'infra_guy', point: '建议对首 token 超时单独设 6s 阈值。' }],
          sentiment: 'positive',
          core_debate: '自建网关维护成本与商用聚合 API 溢价对比',
        },
      },
    },
  });

  const v2exModal = buildBriefingModalItem(v2exItem, 2);
  assert.equal(v2exModal.externalSource, null);
  assert.equal(v2exModal.digest.label, '原帖内容还原');
  assert.equal(v2exModal.digest.keyPoints.length, 2);
  assert.ok(v2exModal.digest.rawPostDisclosure);
  assert.equal(v2exModal.digest.rawPostDisclosure?.subtles.length, 1);
  assert.equal(v2exModal.community?.highlights[0].author, 'infra_guy');

  // Mock/legacy item without content_digest falls back gracefully to summary
  const fallbackModal = buildBriefingModalItem(
    makeBaseItem({
      source_name: '奇客Solidot',
      content_type: 'article',
      original_url: 'https://www.solidot.org/story?sid=1',
      extra: null,
    }),
    4,
  );
  assert.equal(fallbackModal.externalSource, null);
  assert.equal(fallbackModal.digest.label, '核心内容摘要');
  assert.deepEqual(fallbackModal.digest.overviewParagraphs, [
    '基于 Rust 的单文件离线 Agent 运行时，内存占用低于 45MB。',
  ]);
});

test('serializeJsonForScript escapes HTML/script-breaking sequences losslessly', () => {
  const payload = [
    {
      title: '2026-02-18 精选 </script><script>alert("xss")</script> & <p-01>',
      lineSep: 'line1\u2028line2\u2029line3',
    },
  ];
  const encoded = serializeJsonForScript(payload);
  assert.ok(!encoded.includes('</script>'));
  assert.ok(!encoded.includes('<script>'));
  assert.ok(!encoded.includes('&'));
  assert.deepEqual(JSON.parse(encoded), payload);
});

test('extractBriefingNovelty and selectDailyItems pin 今日新东西 at index 0 with search-footprint proof', async () => {
  const { extractBriefingNovelty } = await import('../src/lib/briefing-modal.ts');
  const { isDailyNewThing, selectDailyItems } = await import('../src/lib/daily-items.ts');

  const regularLead = makeBaseItem({
    processed_item_id: 'regular-001',
    rank: 1,
    processed_title: '常规头条项目',
    extra: {},
  });
  const paperHidden = makeBaseItem({
    processed_item_id: 'paper-002',
    rank: 2,
    source_name: 'HuggingFace Papers',
    content_type: 'hf_papers',
  });
  const newThingItem = makeBaseItem({
    processed_item_id: 'novel-003',
    rank: 3,
    processed_title: '12MB 无容器沙箱代理内核 zeroclaw',
    extra: {
      daily_new_thing: true,
      enrichment: {
        novelty: {
          is_verified_new_thing: true,
          is_daily_new_thing: true,
          novelty_kind: 'new_repo',
          kind_label: '新仓库',
          term: 'zeroclaw',
          one_liner: '基于 seccomp-bpf 的 12MB 单文件无容器 Agent 安全沙箱内核',
          why_new: '建仓仅 3 天且搜索引擎历史 0 收录，用内核态系统调用过滤替代容器虚拟化。',
          scarcity_level: 'zero_footprint',
          footprint_label: '全网历史 0 收录',
          search_query: '"zeroclaw"',
          prior_external_hits: 0,
          launch_echo_hits: 2,
          repo_age_days: 3,
        },
      },
    },
  });

  assert.equal(isDailyNewThing(regularLead), false);
  assert.equal(isDailyNewThing(newThingItem), true);
  assert.equal(extractBriefingNovelty(regularLead), null);

  const selected = selectDailyItems([regularLead, paperHidden, newThingItem]);
  assert.deepEqual(
    selected.map((it) => it.processed_item_id),
    ['novel-003', 'regular-001'],
  );

  const leadModal = buildBriefingModalItem(selected[0], 0);
  assert.ok(leadModal.novelty);
  assert.equal(leadModal.novelty?.isDailyNewThing, true);
  assert.equal(leadModal.novelty?.kind, 'new_repo');
  assert.equal(leadModal.novelty?.kindLabel, '新仓库');
  assert.equal(leadModal.novelty?.term, 'zeroclaw');
  assert.equal(leadModal.novelty?.footprintLabel, '全网历史 0 收录');
  assert.equal(leadModal.novelty?.repoAgeLabel, '建仓 3 天');
  assert.equal(leadModal.novelty?.priorExternalHits, 0);
  assert.equal(leadModal.novelty?.launchEchoHits, 2);
});

