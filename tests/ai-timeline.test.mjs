import assert from 'node:assert/strict';
import test from 'node:test';
import events from '../src/lib/ai-timeline/events.json' with { type: 'json' };
import { formatDate, groupByDecade, positionOnScale } from '../src/lib/ai-timeline/format.ts';
import { getSitemapIndexEntries } from '../src/lib/sitemap.ts';

test('Chinese AI Era snapshot has complete sources, valid relations and chronological order', () => {
  const ids = new Set(events.map(event => event.id));
  assert.equal(ids.size, events.length);
  assert.ok(ids.size >= 226);
  const domains = new Set();
  for (const [i, event] of events.entries()) {
    assert.match(event.id, /^\d{4}-[a-z0-9-]+$/);
    assert.ok(event.date >= (events[i - 1]?.date ?? ''));
    assert.match(event.title, /\p{Script=Han}/u);
    assert.match(event.summary, /\p{Script=Han}/u);
    assert.ok(event.sources.length && event.domains.length);
    event.domains.forEach(domain => domains.add(domain));
    for (const source of event.sources) {
      assert.ok(source.title);
      assert.match(new URL(source.url).protocol, /^https?:$/);
    }
    for (const related of event.related) assert.ok(ids.has(related), related);
    assert.match(event.commit, /^[a-f0-9]{40}$/);
  }
  assert.equal(domains.size, 10);
  assert.ok(getSitemapIndexEntries([], []).some(({ url }) => url.endsWith('/sitemap-ai-timeline.xml')));
});

test('dates keep their precision and navigation uses the correct chronological groups', () => {
  assert.equal(formatDate('1703'), '1703年');
  assert.equal(formatDate('1950-10'), '1950年10月');
  assert.equal(formatDate('2022-11-30'), '2022年11月30日');
  assert.equal(positionOnScale('1850', 1700, 2000), 50);
  const groups = groupByDecade(events, e => e.date);
  assert.equal(groups.length, 4);
  assert.deepEqual(groups.flatMap(g => g.decades.flatMap(d => d.items)), events);
});
