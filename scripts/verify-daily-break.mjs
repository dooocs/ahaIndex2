import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parse} from 'parse5';
import {createClient} from '@supabase/supabase-js';
import {shanghaiDate, validBreak} from '../src/lib/daily-break.ts';

function elements(node, predicate) {
  return [...(predicate(node) ? [node] : []), ...(node.childNodes ?? []).flatMap(child => elements(child,predicate))];
}
const attr = (node,name) => node.attrs?.find(a => a.name===name)?.value;
export async function verifyEdition(edition, load = fetch, origin = 'https://www.amazingindex.com') {
  if (edition && !validBreak(edition)) throw Error('The expected edition expired or is incomplete');
  const photos = edition ? [edition.portrait.src, edition.pet.src] : [];
  for (const path of ['/feed','/feed/']) {
    const response = await load(origin + path, {cache:'no-store',signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Feed unavailable: ' + path);
    const page = parse(await response.text());
    if (!elements(page,n => attr(n,'class')?.split(/\s+/).includes('feed-page')).length) throw Error('Feed page missing: ' + path);
    const cards = elements(page,n => attr(n,'data-daily-break') !== undefined);
    if (cards.length !== Number(!!edition)) throw Error('Unexpected number of tea cards: ' + path);
    if (!edition) continue;
    const [card] = cards;
    const urls = elements(card,n => n.tagName === 'img').map(n => attr(n,'src'));
    if (attr(card,'data-break-date') !== edition.edition_date || attr(card,'data-break-revision') !== String(edition.revision)
        || urls.length !== 2 || urls.some((v,i) => v !== photos[i])) throw Error('CDN edition mismatch: ' + path);
  }
  for (const src of photos) {
    const response = await load(src,{signal:AbortSignal.timeout(25000)});
    if (!response.ok || !/^image\/(jpeg|png|webp)\b/.test(response.headers.get('content-type') || '')) throw Error('Missing photo: ' + src);
    const digest = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
    if (!new URL(src).pathname.endsWith('/' + digest + '.' + src.split('.').at(-1))) throw Error('Photo checksum mismatch: ' + src);
  }
}

export async function verifyAndAcknowledge(db, load = fetch, origin) {
  const {data,error} = await db.rpc('sync_today_break');
  if (error && error.code !== 'PGRST202') throw error;
  await verifyEdition(data,load,origin);
  if (data) {
    const ack = await db.rpc('sync_ack_break',{p_date:data.edition_date,p_revision:data.revision});
    if (ack.error || ack.data !== true) throw Error(ack.error?.message || 'Edition changed during verification');
  }
  console.log(data ? 'Verified ' + data.edition_date + ' revision ' + data.revision : 'Verified ordinary feed for ' + shanghaiDate());
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const db = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_BUILD_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  for (let attempt=0; ; attempt++) {
    try { await verifyAndAcknowledge(db); break; }
    catch (e) {
      if (attempt >= 6) throw e;
      console.warn('Waiting for CDN: ' + (e.message || e));
      await new Promise(resolve => setTimeout(resolve, 20000));
    }
  }
}
