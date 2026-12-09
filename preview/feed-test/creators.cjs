const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

const escape = value => String(value).replace(/[&<>"']/g, ch =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
const platform = row => row.platform === 'instagram' ? 'Instagram' : '微博';
const initial = row => escape(row.name[0]);
const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
});
const dayOf = value => value.length === 10 ? value : localDate.format(new Date(value));

function loadCreators() {
  const snapshot = path.join(__dirname, 'samples');
  const rows = JSON.parse(fs.readFileSync(path.join(snapshot, 'creators.json'), 'utf8'));
  const picks = JSON.parse(fs.readFileSync(path.join(__dirname, 'creator-picks.json'), 'utf8'));
  const ids = new Set();
  for (const row of rows) {
    const pick = picks.find(p => p.key === row.key);
    if (!pick || ids.has(row.key) || !/^[a-z-]+$/.test(row.key) || !Number.isFinite(Date.parse(row.published))) throw Error('Invalid sample: ' + row.key);
    const expected = pick.platform === 'instagram' ? 'https://www.instagram.com/'+pick.account+'/p/'+pick.post+'/' : 'https://www.sina.cn/news/detail/'+pick.post+'.html';
    if (row.source !== expected || Object.keys(pick).filter(k => k !== 'post' && k !== 'photoIndex').some(k => row[k] !== pick[k])) throw Error('Sample metadata differs from selected post: ' + row.key);
    if (!/^[a-f0-9]{64}\.webp$/.test(row.image) || Math.min(row.width, row.height) < 1) throw Error('Invalid photo: ' + row.key);
    const data = fs.readFileSync(path.join(snapshot, 'media', row.image));
    if (createHash('sha256').update(data).digest('hex')+'.webp' !== row.image) throw Error('Photo digest mismatch: ' + row.key);
    ids.add(row.key);
  }
  if (!rows.length || rows.length !== picks.length) throw Error('Incomplete creator sample');
  return rows;
}

function post(row) {
  const id = 'sample-' + row.key;
  const label = platform(row);
  const date = dayOf(row.published);
  const credit = '@' + row.account;
  return `<li class="feed-post creator-post" id="${id}" data-author="${id}" data-creator-sample="${row.key}">
    <a class="feed-avatar creator-avatar" href="${escape(row.profile)}" target="_blank" rel="noreferrer" aria-label="${escape(row.name)}的主页">${initial(row)}</a>
    <div class="feed-post-body"><header class="feed-post-head">
      <a class="feed-name" href="${escape(row.profile)}" target="_blank" rel="noreferrer">${escape(row.name)}</a>
      <span class="feed-nickname">${escape(row.tag)}</span><span class="feed-dot" aria-hidden="true">·</span>
      <time class="feed-time" datetime="${escape(row.published)}">${date}</time></header>
      <div class="feed-text feed-main" lang="zh-CN"><p>${escape(row.caption)}</p></div>
      <a class="creator-photo" href="${escape(row.source)}" target="_blank" rel="noreferrer" aria-label="打开${escape(row.name)}的原帖">
        <img src="/feed-test/media/${row.image}" alt="${escape(row.alt)}" width="${row.width}" height="${row.height}" loading="lazy" decoding="async">
      </a><div class="feed-actions creator-credit"><span>${label} · ${escape(credit)}</span>
      <a href="${escape(row.source)}" target="_blank" rel="noreferrer">查看原帖 ↗</a></div>
    </div></li>`;
}

function author(row) {
  return `<li><button type="button" class="feed-author-btn" data-feed-author="sample-${row.key}" data-feed-author-types="fitness" data-feed-name="${escape(row.name)}" aria-pressed="false" aria-label="${escape(row.name)}，${escape(row.tag)}，1 条动态">
    <span class="feed-author-avatar creator-avatar" aria-hidden="true">${initial(row)}</span>
    <span class="feed-author-info"><span class="feed-author-name">${escape(row.name)}</span>
    <span class="feed-author-tag">${escape(row.tag)}</span></span><span class="feed-author-count">1</span></button></li>`;
}

module.exports = {loadCreators, post, author, dayOf};
