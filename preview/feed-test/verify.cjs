const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {parse} = require('parse5');
const {loadCreators, dayOf} = require('./creators.cjs');
const root = process.argv[2];
const base = process.env.PREVIEW_ORIGIN || 'https://www.amazingindex.com';
const creators = loadCreators();
const walk = (n, pred) => [...(pred(n) ? [n] : []), ...(n.childNodes || []).flatMap(c=>walk(c,pred))];
const attr = (n,k) => n?.attrs?.find(a=>a.name===k)?.value;
const one = (n,pred) => walk(n,pred)[0];

function checkSports(d) {
  const all = walk(d, n => n.tagName === 'li' && attr(n,'class')?.split(/\s+/).includes('feed-post'));
  const samples = all.filter(n => attr(n,'data-creator-sample'));
  if (samples.length !== creators.length || one(d,n=>attr(n,'data-daily-break')!==undefined)) throw Error('Incorrect creator stream');
  let previous;
  for (const n of all) {
    const day = dayOf(attr(one(n,c=>c.tagName==='time'),'datetime'));
    if (previous && previous < day) throw Error('Feed order mismatch: '+day);
    previous = day;
  }
  for (const c of creators) {
    const post = samples.find(n=>attr(n,'data-creator-sample')===c.key);
    if (!post || attr(one(post,n=>n.tagName==='img'),'src')!=='/feed-test/media/'+c.image ||
        attr(one(post,n=>n.tagName==='time'),'datetime')!==c.published ||
        !one(post,n=>n.tagName==='a' && attr(n,'href')===c.source)) throw Error('Incomplete post: '+c.name);
    if (one(d,n=>attr(n,'class')==='feed-authors') && !one(d,n=>attr(n,'data-feed-author')===attr(post,'data-author'))) throw Error('Missing author control: '+c.name);
  }
  console.log(all.length, 'posts with',samples.length,'dated creator photos and permalinks');
}

const retiredMedia = fs.readFileSync(path.join(__dirname, 'retired-tea-media.txt'), 'utf8').trim().split(/\s+/)
  .filter(name => !creators.some(row => row.image === name));

async function checkGone(relative) {
  const res = await fetch(base + relative, {signal: AbortSignal.timeout(18000), redirect: 'manual'});
  await res.body?.cancel();
  if (![404, 410].includes(res.status)) throw Error('Retired URL returned ' + res.status + ': ' + relative);
}

async function verify() {
  const local = fs.readFileSync(path.join(root,'index.html'),'utf8');
  const wanted = local.match(/name="feed-test-release" content="([0-9a-f]+)"/)[1];
  for (const suffix of ['', '/', '/index.html', '/?sample=fitness', '/?view=framed', '/?day=2026-12-11']) {
    const url = base + '/feed-test' + suffix;
    const res = await fetch(url, {signal: AbortSignal.timeout(18000), cache: 'no-store'});
    const html = await res.text();
    const d = parse(html);
    if (!res.ok || attr(one(d,n=>attr(n,'name')==='feed-test-release'),'content')!==wanted ||
        !attr(one(d,n=>attr(n,'name')==='robots'),'content')?.includes('noindex') ||
        html.includes('/feed-test/tea') || html.includes('daily-break-preview')) throw Error('Stale creator preview: ' + url);
    checkSports(d);
  }
  for (const suffix of ['', '/', '/index.html', '/?view=framed', '/?day=2026-12-11']) {
    await checkGone('/feed-test/tea' + suffix);
  }
  for (let start = 0; start < retiredMedia.length; start += 5) {
    await Promise.all(retiredMedia.slice(start, start + 5).map(name => checkGone('/feed-test/media/' + name)));
  }
  const photos = fs.readdirSync(path.join(root,'media'));
  for (const f of photos) {
    const r = await fetch(base+'/feed-test/media/'+f,{signal:AbortSignal.timeout(22000)});
    if (!r.ok || !/^image\/webp\b/i.test(r.headers.get('content-type')||'') ||
        createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex')+'.webp'!==f) throw Error('Photo mismatch: '+f);
  }
  console.log(photos.length,'published photo hashes verified');
}
(async()=>{
  for(let attempt=1; ; attempt++) {
    try {await verify(); break;}
    catch(e) {if(attempt>=12) throw e; console.warn(e.message); await new Promise(r=>setTimeout(r,15000));}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
