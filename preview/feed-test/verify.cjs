const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {parse} = require('parse5');
const {loadEditions} = require('./edition.cjs');
const {loadCreators, dayOf} = require('./creators.cjs');
const root = process.argv[2];
const base = process.env.PREVIEW_ORIGIN || 'https://www.amazingindex.com';
const creators = loadCreators();
const editions = loadEditions();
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

function checkEdition(n,row) {
  const a = one(n,c=>c.tagName==='article');
  if (attr(a,'data-break-date')!==row.date) throw Error('Missing edition '+row.date);
  const links = new Set(walk(a,c=>c.tagName==='a').map(c=>attr(c,'href')));
  const photos = walk(a,c=>c.tagName==='img').map(c=>attr(c,'src'));
  if (photos.length!==3 || !links.has(row.history.url)) throw Error('Incomplete tea edition '+row.date);
  for (const img of [row.history.image,row.fashion.image,row.pet.image]) {
    if (!photos.includes('/feed-test/media/'+img.file) || !links.has(img.source) || !links.has(img.licenseUrl)) throw Error('Invalid tea credit on '+row.date);
  }
}
function checkTea(d) {
  const slot = one(d,n=>attr(n,'id')==='daily-break-preview');
  if (!slot || attr(slot,'data-view')!=='immersive' || one(d,n=>attr(n,'data-creator-sample'))) throw Error('Incorrect tea view');
  const templates = walk(slot,n=>n.tagName==='template');
  if (templates.length!==editions.length || walk(slot,n=>n.tagName==='article').length!==1) throw Error('Incomplete preview week');
  checkEdition(slot, editions[0]);
  templates.forEach((t,i)=>checkEdition(t.content,editions[i]));
}

async function verify() {
  for (const [section,check] of [['',checkSports],['/tea',checkTea]]) {
    const local = fs.readFileSync(path.join(root,section.slice(1),'index.html'),'utf8');
    const wanted = local.match(/name="feed-test-release" content="([0-9a-f]+)"/)[1];
    for (const suffix of ['', '/']) {
      const url = base+'/feed-test'+section+suffix;
      const res = await fetch(url,{signal:AbortSignal.timeout(18000),cache:'no-store'});
      const d = parse(await res.text());
      if (!res.ok || attr(one(d,n=>attr(n,'name')==='feed-test-release'),'content')!==wanted) throw Error('Stale preview: '+url);
      check(d);
    }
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
