const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {parse} = require('parse5');
const root = process.argv[2];
const base = process.env.PREVIEW_ORIGIN || 'https://www.amazingindex.com';
const local = fs.readFileSync(path.join(root,'index.html'),'utf8');
const release = local.match(/name="feed-test-release" content="([0-9a-f]+)"/)[1];
const hash = b => createHash('sha256').update(b).digest('hex');
const walk = (n, test) => [...(test(n) ? [n] : []), ...(n.childNodes || []).flatMap(c => walk(c,test))];
const attr = (n,k) => n.attrs?.find(a=>a.name===k)?.value;
async function verify() {
  for (const url of ['/feed-test','/feed-test/']) {
    const res = await fetch(base + url,{signal:AbortSignal.timeout(15000),cache:'no-store'});
    const d = parse(await res.text());
    const slots = walk(d,n=>attr(n,'data-feed-test-preview')!==undefined);
    if (!res.ok || slots.length!==1 || !walk(d,n=>attr(n,'name')==='feed-test-release' && attr(n,'content')===release).length) throw Error('Stale preview at ' + url);
    const [slot] = slots;
    const posts = walk(d,n=>n.tagName==='li' && attr(n,'class')?.split(/\s+/).includes('feed-post'));
    if (posts.length) {
      const siblings = slot.parentNode.childNodes.filter(n=>n.tagName==='li');
      if (siblings.indexOf(slot)!==Math.min(3,posts.length)) throw Error('Incorrect card placement');
    }
    if (walk(slot,n=>n.tagName==='template').length!==7 || walk(slot,n=>n.tagName==='article').length!==1) throw Error('Incorrect edition set');
    console.log(url,res.status,'posts',posts.length,'preview placement OK');
  }
  const assets = fs.readdirSync(path.join(root,'media'));
  for (const file of assets) {
    const r = await fetch(base+'/feed-test/media/'+file,{signal:AbortSignal.timeout(20000)});
    if (!r.ok || !/^image\/webp\b/i.test(r.headers.get('content-type')||'') || hash(Buffer.from(await r.arrayBuffer()))+'.webp'!==file) throw Error('Image verification failed for '+file);
  }
  console.log(assets.length,'published images verified',release);
}
(async()=>{
  for(let attempt=1; ; attempt++) {
    try { await verify(); break; }
    catch(e) { if(attempt>=12) throw e; console.warn(e.message); await new Promise(r=>setTimeout(r,15000)); }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
