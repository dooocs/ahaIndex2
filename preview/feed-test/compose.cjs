const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {parse, parseFragment, serialize, serializeOuter} = require('parse5');

const [source, destination] = process.argv.slice(2);
if (!source || !destination) throw Error('Expected the published feed HTML path and the output directory');
const doc = parse(fs.readFileSync(source, 'utf8'));
const elements = (node, match) => [...(match(node) ? [node] : []), ...(node.childNodes || []).flatMap(c => elements(c, match))];
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
function setAttr(node, name, value) {
  const a = node.attrs.find(a => a.name === name);
  if (a) a.value = value;
  else node.attrs.push({name, value});
}
function remove(node) {node.parentNode.childNodes = node.parentNode.childNodes.filter(c => c !== node);}
function appendBefore(parent, before, fragment) {
  const i = before ? parent.childNodes.indexOf(before) : parent.childNodes.length;
  for (const child of fragment.childNodes) child.parentNode = parent;
  parent.childNodes.splice(i, 0, ...fragment.childNodes);
}
const one = (node, predicate) => elements(node,predicate)[0];
const head = one(doc, n => n.tagName === 'head');
const feed = one(doc, n => attr(n,'class')?.split(/\s+/).includes('feed-page'));
if (!head || !feed) throw Error('The supplied page is not the published feed');
for (const n of elements(doc, n => attr(n,'data-break-row') !== undefined)) remove(n);
for (const n of elements(doc, n => attr(n,'data-daily-break') !== undefined)) remove(n);
// Preview visits should not create advertising or analytics impressions.
for (const n of elements(doc, n => n.tagName === 'script')) {
  const body = n.childNodes?.map(c => c.value || '').join('') || '';
  if (/googlesyndication|googletagmanager|google-analytics|clarity\.ms|clarityProjectId|gtag\(/.test((attr(n,'src') || '') + body)) remove(n);
}
for (const n of elements(doc, n => n.tagName === 'meta' && attr(n,'name') === 'robots')) remove(n);
const editions = elements(parseFragment(fs.readFileSync(path.join(__dirname,'editions.html'),'utf8')), n => n.tagName === 'article');
if (editions.length !== 7) throw Error('Expected seven rehearsed editions');
const dates = editions.map(n => attr(n,'data-break-date'));
const baseDate = dates[0];
const release = crypto.createHash('sha256').update(dates.join()).update(fs.readFileSync(source)).update(serializeOuter(editions[0])).digest('hex').slice(0,16);
const extraStyle = fs.readFileSync(path.join(__dirname,'card.css'),'utf8') + `
.feed-test-note{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid var(--border,#d9d3c8);margin:0 0 12px;padding:0 0 10px;font-size:12px;color:var(--ink-muted,#675f55)}
.feed-test-note a,.feed-test-picker label{color:inherit}.feed-test-picker{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin:-12px 0 22px;font-size:12px;color:var(--ink-muted,#675f55)}.feed-test-picker select{font:inherit;background:var(--paper,#fffaf2);color:inherit;border:1px solid var(--border,#d9d3c8);border-radius:4px;padding:3px 6px}.feed-test-issue[hidden]{display:none!important}#daily-break-preview{scroll-margin-top:85px}
`;
appendBefore(head,null,parseFragment('<meta name="robots" content="noindex,nofollow,noarchive"><meta name="feed-test-release" content="'+release+'"><style>'+extraStyle+'</style>'));
const nav = elements(doc,n=>n.tagName==='a' && attr(n,'aria-current')==='page');
for (const link of nav) if (/^\/feed\/?$/.test(attr(link,'href')||'')) setAttr(link,'href','/feed-test/');
const title = one(head,n=>n.tagName==='title');
if (title?.childNodes[0]) title.childNodes[0].value = '动态 · 每日茶歇预览 | 向上研究所';
const stream = one(feed,n=>attr(n,'data-feed-stream')!==undefined);
const posts = stream ? stream.childNodes.filter(n=>n.tagName === 'li' && attr(n,'class')?.split(/\s+/).includes('feed-post')) : [];
const empty = one(feed,n=>attr(n,'class')?.split(/\s+/).includes('feed-empty'));
if (!posts.length && !empty) throw Error('Expected a valid feed stream or an empty state');
const top = stream || empty;
appendBefore(top.parentNode,top,parseFragment('<div class="feed-test-note"><span>每日茶歇 · 七日试排</span><a href="#daily-break-preview" data-astro-reload>跳到茶歇 ↓</a></div>'));
const picker = '<div class="feed-test-picker"><label for="tea-preview-date">切换试排日期</label><select id="tea-preview-date">'+dates.map(d=>'<option value="'+d+'">'+d+'</option>').join('')+'</select></div>';
const templates = editions.map((n,i)=>'<template data-tea-template="'+dates[i]+'">'+serializeOuter(n)+'</template>').join('');
const tag = posts.length ? 'li' : 'div';
const slot = '<'+tag+' id="daily-break-preview" class="feed-test-issue" data-feed-test-preview="'+baseDate+'"><div data-tea-current>'+serializeOuter(editions[0])+'</div>'+picker+templates+'</'+tag+'>';
if (posts.length) {
  const anchor = posts[Math.min(3,posts.length)-1];
  appendBefore(stream,stream.childNodes[stream.childNodes.indexOf(anchor)+1],parseFragment(slot));
} else appendBefore(empty.parentNode,empty.parentNode.childNodes[empty.parentNode.childNodes.indexOf(empty)+1],parseFragment(slot));
const previewScript = fs.readFileSync(path.join(__dirname,'interactions.js'),'utf8');
appendBefore(one(doc,n=>n.tagName==='body'),null,parseFragment('<script>'+previewScript+'</script>'));
fs.mkdirSync(destination,{recursive:true});
fs.cpSync(path.join(__dirname,'media'),path.join(destination,'media'),{recursive:true});
fs.writeFileSync(path.join(destination,'index.html'),serialize(doc));
console.log('Public feed posts:',posts.length,'; preview edition:',dates.join(', '),'; release:',release);
