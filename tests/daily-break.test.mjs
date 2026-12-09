import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {shanghaiDate,validBreak,breakInsertAfter} from '../src/lib/daily-break.ts';
import {verifyEdition} from '../scripts/verify-daily-break.mjs';
import {selectPages} from '../scripts/lib/deploy-files.mjs';

const bytes = Buffer.from('photo test bytes');
const src = 'https://www.amazingindex.com/media/daily-break/' + createHash('sha256').update(bytes).digest('hex') + '.jpg';
const photo = {id:'p',src,caption:'摄影',credit:'作者',license:'CC BY 4.0',source_url:'https://example.org/photo',license_url:'https://creativecommons.org/licenses/by/4.0/'};
const edition = {edition_date:shanghaiDate(),revision:2,template_key:'daily_break_v1',portrait:photo,pet:{...photo,id:'t'},joke:{id:'j',text:'笑话'}};
const page = (revision=2) => '<main class="feed-page"><article data-daily-break data-break-date="'+edition.edition_date+'" data-break-revision="'+revision+'"><img src="'+src+'"><img src="'+src+'"></article></main>';
test('Shanghai midnight, short feeds, and publishable payload', () => {
  assert.equal(shanghaiDate(new Date('2026-12-09T16:00:00Z')),'2026-12-10');
  assert.deepEqual([0,1,2,3,9].map(breakInsertAfter),[0,1,2,3,3]);
  assert.ok(validBreak(edition));
  assert.ok(!validBreak({...edition,edition_date:'2000-01-01'}));
  assert.ok(!validBreak({...edition,pet:{...photo,src:'https://example.org/image.jpg'}}));
  assert.ok(!validBreak({...edition,portrait:{...photo,source_url:'javascript:alert(1)'}}));
});
test('only the feed publisher can replace either public object', () => {
  const keys=['index.html','feed/index.html','feed'];
  for (const mode of ['daily','full']) assert.deepEqual(selectPages(keys,mode),['index.html']);
  assert.deepEqual(selectPages(keys,'feed'),['feed/index.html']);
});
test('check both public URLs and image bytes before issuing a receipt', async () => {
  const urls=[];
  const respond = (u,rev=2,content=bytes) => u===src ? new Response(content,{headers:{'content-type':'image/jpeg'}}) : new Response(page(rev));
  await verifyEdition(edition,async u=>{urls.push(u);return respond(u)});
  assert.deepEqual(urls.slice(0,2),['https://www.amazingindex.com/feed','https://www.amazingindex.com/feed/']);
  await assert.rejects(verifyEdition(edition,async u=>respond(u,u.endsWith('/feed/')?1:2)), /mismatch/);
  await assert.rejects(verifyEdition(edition,async u=>respond(u,2,'different')), /checksum/);
  await assert.rejects(verifyEdition(null,async()=>new Response(page())), /number/);
});
