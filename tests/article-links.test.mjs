import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedLinks } from '../src/lib/article-links.ts';

test('links to retired articles disappear in all site URL forms and return on restore', async () => {
  const retired = [
    '/article/old',
    'https://www.amazingindex.com/article/old#summary',
    'https://amazingindex.com/article/old/?utm=test',
    '//www.amazingindex.com/article/old/index.html',
  ].map(url => ({url}));
  const others = [
    {url: '/article/old-new', title: 'Earlier edition'},
    {url: 'https://example.org/article/old'},
    {url: '/daily/2026-10-01'},
  ];
  const links = Object.freeze([...retired, ...others]);
  const ids = new Set(['old-new']);
  assert.deepEqual(await publishedLinks(links, async () => ids), others);
  ids.add('old');
  assert.deepEqual(await publishedLinks(links, async () => ids), links);
});

test('external-only pages need no inventory, and a broken inventory fails closed', async () => {
  const unavailable = async () => { throw Error('inventory unavailable'); };
  const external = {url: 'https://example.org/elsewhere'};
  assert.deepEqual(await publishedLinks([null, {}, external], unavailable), [external]);
  assert.deepEqual(await publishedLinks(undefined, unavailable), []);
  await assert.rejects(publishedLinks([{url: '/article/pending'}], unavailable), /inventory unavailable/);
});
