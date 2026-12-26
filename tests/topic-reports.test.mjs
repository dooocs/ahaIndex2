import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeTopicReport,
  topicReportsToScoreRows,
} from '../src/lib/topic-reports.ts';
import {
  getAllDates,
  getLatestDate,
  getNeighborDates,
  getScoreRows,
  getTopicReportsByDate,
} from '../src/lib/queries.ts';
import { buildMockTopicReports, startMockSupabase } from '../scripts/dev/mock-supabase.mjs';
import { createBuildClient } from '../src/lib/supabase.ts';

test('normalizeTopicReport sanitizes blueprints, watchlist, and cluster signals', () => {
  const raw = buildMockTopicReports('2026-12-25')[0];
  const report = normalizeTopicReport(raw);
  assert.ok(report);
  assert.equal(report.report_date, '2026-12-25');
  assert.equal(report.featured_blueprints.length, 2);
  assert.equal(report.featured_blueprints[0].grade, 'S');
  assert.equal(report.featured_blueprints[0].primary_playbook, 'CHINA_ARBITRAGE');
  assert.equal(report.watchlist_items.length, 2);
  assert.equal(report.cluster_signals.length, 1);
  assert.equal(normalizeTopicReport(null), null);
  assert.equal(normalizeTopicReport({ report_date: 'bad-date', topic_id: 'x', topic_title: 'y' }), null);

  // Meta search/probe prefixes are stripped automatically
  const noisy = buildMockTopicReports('2026-12-25')[0];
  noisy.featured_blueprints[0].external_facts_verified.china_market_status = '搜索结果显示：国内尚无免费大厂垄断';
  const cleanedReport = normalizeTopicReport(noisy);
  assert.equal(cleanedReport?.featured_blueprints[0].external_facts_verified.china_market_status, '国内尚无免费大厂垄断');
});

test('topicReportsToScoreRows synthesizes score rows only for dates absent from legacy editions and supports empty S/A days', () => {
  const report = normalizeTopicReport(buildMockTopicReports('2026-12-25')[0]);
  assert.ok(report);

  // Skipped when legacy edition already exists for that date
  assert.equal(topicReportsToScoreRows([report], new Set(['2026-12-25'])).length, 0);

  // Produces ranked ScoreRows for new proposition-only dates
  const rows = topicReportsToScoreRows([report], new Set(['2026-12-20']));
  assert.equal(rows.length, 4);
  assert.equal(rows[0].snapshot_date, '2026-12-25');
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].aha_index, 0.91);
  assert.ok(rows[0].processed_title?.includes('documenso/documenso'));

  // Empty S/A + empty B day still yields 1 summary ledger row so summary.json stays contiguous
  const quietDay = normalizeTopicReport({
    report_date: '2026-12-26',
    topic_id: 'saas_opportunity',
    topic_order: 1,
    topic_title: '命题一 · GitHub 开源项目 SaaS 化机会',
    topic_subtitle: '',
    stats_summary: { total_scanned: 42, dedup_skipped: 12, rule_filtered: 25, triage_filtered: 3, deep_evaluated: 2 },
    featured_blueprints: [],
    watchlist_items: [],
    cluster_signals: [],
  });
  assert.ok(quietDay);
  const quietRows = topicReportsToScoreRows([quietDay]);
  assert.equal(quietRows.length, 1);
  assert.equal(quietRows[0].snapshot_date, '2026-12-26');
});

test('queries.ts gracefully falls back when published_daily_topic_reports does not exist and unifies dates when present', async () => {
  // 1. Without published_daily_topic_reports (PGRST205 missing table)
  const legacyServer = await startMockSupabase({ port: 0, latestDate: '2026-02-20' });
  try {
    const port = legacyServer.address().port;
    const db = createBuildClient(`http://127.0.0.1:${port}`, 'sb_publishable_mock');
    assert.deepEqual(await getTopicReportsByDate(db, '2026-02-20'), []);
    assert.equal(await getLatestDate(db), '2026-02-20');
  } finally {
    await new Promise((r) => legacyServer.close(r));
  }

  // 2. With a newer proposition edition (2026-02-22) beyond legacy published_edition_items (2026-02-20)
  const baseFixture = (await import('../scripts/dev/mock-supabase.mjs')).buildFixture();
  const topicFixture = {
    ...baseFixture,
    published_daily_topic_reports: buildMockTopicReports('2026-02-22'),
  };
  const topicServer = await startMockSupabase({ port: 0, latestDate: '2026-02-22', fixture: topicFixture });
  try {
    const port = topicServer.address().port;
    const db = createBuildClient(`http://127.0.0.1:${port}`, 'sb_publishable_mock');
    assert.equal(await getLatestDate(db), '2026-02-22');
    const allDates = await getAllDates(db);
    assert.equal(allDates[0], '2026-02-22');
    assert.equal(allDates[1], '2026-02-20');
    const neighbors = await getNeighborDates(db, '2026-02-22');
    assert.equal(neighbors.prev, '2026-02-20');
    assert.equal(neighbors.next, null);
    const reports = await getTopicReportsByDate(db, '2026-02-22');
    assert.equal(reports.length, 1);
    assert.equal(reports[0].featured_blueprints.length, 2);
    const scores = await getScoreRows(db);
    assert.equal(scores[0].snapshot_date, '2026-02-22');
  } finally {
    await new Promise((r) => topicServer.close(r));
  }
});
