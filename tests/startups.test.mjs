import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { catalog, pick, topics, growth, shanghaiDate, amount } from '../src/lib/startups/model.ts';
import { getSitemapIndexEntries } from '../src/lib/sitemap.ts';

const folder = new URL('../src/data/startups/', import.meta.url);
const editions = Object.fromEntries(readdirSync(folder).filter(name => name.endsWith('.json'))
  .map(name => [name, JSON.parse(readFileSync(new URL(name, folder), 'utf8'))]));
const rows = catalog(editions, '9999-12-31');
const first = catalog(editions, '2026-12-13');
const find = id => first.find(p => p.slug === id);

test('published case files have valid dated sources, distinct domains and unique slugs', () => {
  assert.equal(first.length, 50);
  assert.equal(new Set(rows.map(x => x.slug)).size, rows.length);
  assert.ok(getSitemapIndexEntries([], []).some(e => e.url.endsWith('/sitemap-startups.xml')));
  assert.ok(first.filter(p => topics(p).includes('一个人，一万元')).length >= 3);
  assert.ok(first.some(p => topics(p).includes('小而美的网站')));
  assert.equal(amount({ usd:10000, qualifier:'五位数' }), '五位数美元');
});
test('growth excludes estimates and thresholds and does not invent dates', () => {
  assert.equal(growth(find('simple-analytics')).days, 30);
  assert.equal(growth(find('screenshotone')).percent, 100);
  assert.equal(growth(find('screenshotone')).days, undefined);
  assert.equal(growth(find('shipfast')), undefined);
  assert.equal(growth(find('photo-ai')), undefined);
  assert.equal(growth(find('tally')).end.usd, 8500);
});
test('Shanghai editions rotate the featured story without leaking future material', () => {
  assert.equal(shanghaiDate(new Date('2026-12-12T16:00:00Z')), '2026-12-13');
  assert.equal(pick(rows,'2026-12-12'), undefined);
  assert.equal(pick(rows,'2026-12-13').slug, first[0].slug);
  assert.equal(pick(first,'2026-12-14').slug, first[1].slug);
  assert.deepEqual(catalog(editions,'2026-12-12'), []);
});
test('the second edition appears on its date with its own featured case and collections', () => {
  const date = '2026-12-14';
  const second = catalog(editions, date);
  assert.equal(second.length, 53);
  assert.equal(pick(second, date).slug, 'friday');
  assert.ok(topics(pick(second, date)).includes('低谷与转折'));
  assert.ok(!first.some(p => p.slug === 'friday'));
  assert.equal(pick(second, '2026-12-13').slug, 'screenshotone');
});
test('conflicting slugs, links, dates, and mixed income measures cannot be published', () => {
  const base = find('plausible');
  const load = (...a) => catalog({'2026-12-13.json':a}, '2026-12-13');
  assert.throws(() => load(base,base));
  assert.throws(() => load(base,{...base,slug:'duplicate'}));
  assert.throws(() => load({...base, url:'javascript:alert(1)'}));
  assert.throws(() => load({...base, topics:['一个人，一万元']}));
  assert.throws(() => load({...base, topics:['fake']}));
  for (const field of [{date:'2025-02-29'},{date:'2032'},{source:'http://example.com'},{usd:-1},
    {source:'https://trustmrr.com/startup/no'}]) {
    assert.throws(() => load({...base,history:[{...base.history[0],...field}]}));
  }
  const next = {...base, history:[...base.history,{date:'2026-12-14',usd:4000,source:'https://example.com'}]};
  const add = x => catalog({'2026-12-13.json':[base],'2026-12-14.json':[x]}, '2026-12-14');
  assert.equal(add(next).length,1);
  assert.throws(() => add({...next,metric:'ARR'}));
  const newer = {...next, history:[...next.history,{date:'2026-12-15',usd:5000,source:'https://example.com'}]};
  const series = {'2026-12-13.json':[base],'2026-12-15.json':[next,newer]};
  assert.throws(() => catalog(series,'2026-12-15'), /duplicate product/);
  assert.deepEqual(catalog(series,'2026-12-14')[0].history, base.history);
});

test('optional startup marks have a source, a matching case and a local WebP', () => {
  const icons = JSON.parse(readFileSync(new URL('../src/lib/startups/icons.json', import.meta.url), 'utf8'));
  const images = new URL('../public/startup-icons/', import.meta.url);
  assert.deepEqual(readdirSync(images).filter(f => f.endsWith('.webp')).sort(), Object.keys(icons).map(slug => slug+'.webp').sort());
  for (const [slug, source] of Object.entries(icons)) {
    assert.ok(rows.some(p => p.slug === slug), slug);
    assert.equal(new URL(source).protocol, 'https:');
    assert.equal(readFileSync(new URL(slug+'.webp', images)).toString('ascii', 8, 12), 'WEBP', slug);
  }
});
