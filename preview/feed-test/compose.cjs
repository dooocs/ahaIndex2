const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {parse, parseFragment, serialize} = require('parse5');
const {loadCreators, post, author, dayOf} = require('./creators.cjs');

const [source, destination] = process.argv.slice(2);
if (!source || !destination) throw Error('Expected the published feed HTML path and the output directory');
const published = fs.readFileSync(source, 'utf8');
const local = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const elements = (node, pred) => [...(pred(node) ? [node] : []), ...(node.childNodes || []).flatMap(c => elements(c, pred))];
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
const hasClass = (n, cls) => attr(n, 'class')?.split(/\s+/).includes(cls);
const first = (node, pred) => elements(node, pred)[0];
function setAttr(node, name, value) {
  const a = node.attrs.find(a => a.name === name);
  if (a) a.value = value;
  else node.attrs.push({name, value});
}
function remove(node) {node.parentNode.childNodes = node.parentNode.childNodes.filter(c => c !== node);}
function insert(parent, before, markup) {
  const idx = before ? parent.childNodes.indexOf(before) : parent.childNodes.length;
  const children = parseFragment(markup).childNodes;
  for (const child of children) child.parentNode = parent;
  parent.childNodes.splice(idx, 0, ...children);
  return children[0];
}
function changeText(node, text) {
  if (node) node.childNodes = [{nodeName:'#text', value:text, parentNode:node}];
}

function base(doc, title, description, url, type) {
  const head = first(doc, n => n.tagName === 'head');
  const body = first(doc, n => n.tagName === 'body');
  const feed = first(doc, n => hasClass(n,'feed-page'));
  if (!head || !feed || !body) throw Error('Missing published feed structure');
  for (const n of elements(doc, n => n.tagName === 'script')) {
    const content = n.childNodes?.map(c => c.value || '').join('') || '';
    if (/googlesyndication|googletagmanager|google-analytics|clarity\.ms|clarityProjectId|gtag\(/.test((attr(n,'src') || '') + content)) remove(n);
  }
  for (const n of elements(doc, n => attr(n,'data-break-row') !== undefined || attr(n,'data-daily-break') !== undefined)) remove(n);
  for (const n of elements(head, n => n.tagName === 'meta')) {
    const key = attr(n,'name') || attr(n,'property');
    if (key === 'robots') remove(n);
    if (['og:title','twitter:title'].includes(key)) setAttr(n, 'content', title+' | 向上研究所');
    if (['description','og:description','twitter:description'].includes(key)) setAttr(n, 'content', description);
    if (key === 'og:url') setAttr(n, 'content', 'https://www.amazingindex.com'+url);
  }
  for (const n of elements(head,n => attr(n,'rel') === 'canonical')) setAttr(n,'href','https://www.amazingindex.com'+url);
  for (const n of elements(doc,n=>n.tagName==='a' && attr(n,'aria-current')==='page')) {
    if (/^\/feed\/?$/.test(attr(n,'href') || '')) setAttr(n,'href','/feed-test/');
  }
  insert(head, null, '<meta name="robots" content="noindex,nofollow,noarchive">');
  setAttr(feed,'data-feed-test-preview',type);
  changeText(first(head, n => n.tagName === 'title'), title+' | 向上研究所');
  changeText(first(feed, n => n.tagName === 'h1'), title);
  const panel = first(doc,n => hasClass(n,'feed-overview'));
  if (panel) {
    changeText(first(panel,n=>n.tagName==='em'),title);
    changeText(first(panel,n=>hasClass(n,'panel-text')),description);
  }
  return {doc, head, body, feed, panel};
}

function finish(page, directory) {
  const release = crypto.createHash('sha256').update(serialize(page.doc)).digest('hex').slice(0,16);
  insert(page.head, null, '<meta name="feed-test-release" content="'+release+'">');
  fs.mkdirSync(directory, {recursive:true});
  fs.writeFileSync(path.join(directory,'index.html'), serialize(page.doc));
  return release;
}

// The retirement run uses the published creator snapshot so its posts stay intact.
function retireLink(doc) {
  const link = first(doc, n => n.tagName === 'a' && attr(n, 'href') === '/feed-test/tea/');
  const script = first(doc, n => n.tagName === 'script' && n.childNodes.some(c => c.value?.includes("location.hash === '#daily-break-preview'")));
  const release = first(doc, n => attr(n, 'name') === 'feed-test-release');
  if (!link || !script || !release) throw Error('Unrecognized creator preview');
  remove(link);
  changeText(script, local('sample-view.js'));
  remove(release);
  finish({doc, head: first(doc, n => n.tagName === 'head')}, destination);
}

function buildCreatorPage(doc) {
  const creators = loadCreators();
  const bounds = creators.map(r => dayOf(r.published)).sort();
  const timespan = bounds[0]+' 至 '+bounds.at(-1);
  const page = base(doc, '动态试采', `现有动态与 ${creators.length} 位运动博主的原帖一起按发表日期排列。选入的运动照片发布于 ${timespan}。`, '/feed-test/', 'creators');
  let stream = first(page.feed,n => attr(n,'data-feed-stream') !== undefined);
  if (!stream) {
    for (const n of elements(page.feed,n => hasClass(n,'feed-empty') && attr(n,'data-feed-type-empty') === undefined)) remove(n);
    stream = insert(page.feed,null,'<ol class="feed-stream" data-feed-stream></ol>');
  }
  const empty = first(page.feed,n => attr(n,'data-feed-type-empty') !== undefined);
  changeText(empty,'这次预览里还没有这类博主的动态。');
  const publishedPosts = stream.childNodes.filter(n=>hasClass(n,'feed-post'));
  for (const row of creators) {
    const date = dayOf(row.published);
    const next = stream.childNodes.find(n => {
      if (!hasClass(n,'feed-post')) return false;
      const stamp = attr(first(n,c => c.tagName==='time'), 'datetime');
      // A date-only post follows timed posts from the same local day.
      if (dayOf(stamp) !== date) return dayOf(stamp) < date;
      return row.published.length > 10 && (stamp.length === 10 || Date.parse(stamp) < Date.parse(row.published));
    });
    insert(stream,next,post(row));
  }
  const ranking = page.panel && first(page.panel,n=>hasClass(n,'feed-authors'));
  if (ranking) for (const row of creators) insert(ranking,null,author(row));
  insert(page.feed, empty || stream, `<nav class="creator-nav" aria-label="动态试采预览"><span>本次试采 · ${creators.length} 位运动博主</span><a data-sample-toggle href="/feed-test/?sample=fitness">连看这 ${creators.length} 条</a></nav>`);
  insert(page.head,null,'<style>'+local('creators.css')+'</style>');
  insert(page.body,null,'<script>'+local('sample-view.js')+'</script>');
  finish(page, destination);
}

const doc = parse(published);
if (first(doc, n => attr(n, 'data-feed-test-preview') === 'creators')) retireLink(doc);
else buildCreatorPage(doc);
fs.cpSync(path.join(__dirname,'samples','media'),path.join(destination,'media'),{recursive:true});
