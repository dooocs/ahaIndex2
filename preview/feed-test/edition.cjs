const fs = require('node:fs');
const path = require('node:path');

const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const link = (url, label) => `<a href="${escape(url)}" target="_blank" rel="noreferrer">${escape(label)}</a>`;
const shortDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' });

function imageTag(image) {
  return `<img src="/feed-test/media/${image.file}" width="${image.width}" height="${image.height}" alt="${escape(image.alt)}" loading="lazy" decoding="async" data-break-asset>`;
}

function figure(item, kind) {
  return `<figure class="tea-${kind}" data-tea-${kind}>${imageTag(item.image)}
    <figcaption><strong>${escape(item.name)}</strong><span>${escape(item.caption)}</span></figcaption>
  </figure>`;
}

function credit(image, label) {
  const license = image.license === 'Public domain' ? '公有领域' : image.license;
  return `<li>${escape(label)} · ${link(image.source, image.credit)} · ${link(image.licenseUrl, license)}</li>`;
}

function renderEdition({date, history, fashion, pet, joke}) {
  const titleId = 'tea-story-' + date;
  return `<article class="tea-card" data-daily-break data-break-date="${date}" data-break-revision="2" aria-labelledby="${titleId}">
    <p class="tea-series">每日茶歇</p>
    <div class="tea-story" data-tea-history>
      <div class="tea-story-copy">
        <p class="tea-dateline"><time datetime="${history.year}${date.slice(4)}">${shortDate.format(new Date(date + 'T12:00:00Z'))}</time><span aria-hidden="true">·</span>历史上的今天</p>
        <h2 id="${titleId}">${escape(history.headline)}</h2>
        <p class="tea-story-text">${escape(history.body)}</p>
        <p class="tea-source">${link(history.url, history.source + ' ↗')}</p>
      </div>
      <a class="tea-portrait" href="${escape(history.image.source)}" aria-label="${escape(history.person)}的肖像与出处" target="_blank" rel="noreferrer">${imageTag(history.image)}</a>
    </div>
    <div class="tea-spread">
      ${figure(fashion, 'fashion')}
      <div class="tea-aside">
        ${figure(pet, 'pet')}
        <aside class="tea-joke" aria-label="今日一笑"><p class="tea-kicker">今日一笑</p><p>${escape(joke)}</p></aside>
      </div>
    </div>
    <details class="tea-credits"><summary>图片署名</summary>
      <ul>${credit(history.image, history.person)}${credit(fashion.image, fashion.name)}${credit(pet.image, pet.name)}</ul>
      <small>图片经缩放，以 WebP 展示。</small>
    </details>
  </article>`;
}

function loadEditions() {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'editions.json'), 'utf8'));
  if (rows.length !== 7) throw Error('Expected seven days in the test week');
  const media = new Set();
  const people = new Set();
  const models = new Set();
  for (const [i, row] of rows.entries()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
        (i > 0 && Date.parse(row.date) - Date.parse(rows[i - 1].date) !== 86400000)) throw Error('Non-consecutive edition date');
    if (!/^\d{4}$/.test(row.history.year) || !row.history.person || !row.history.headline || !row.history.body || !row.joke ||
        !row.fashion.name || !row.pet.name || new URL(row.history.url).protocol !== 'https:') throw Error('Incomplete edition on ' + row.date);
    people.add(row.history.person);
    models.add(row.fashion.name);
    for (const image of [row.history.image, row.fashion.image, row.pet.image]) {
      if (!/^[0-9a-f]{64}\.webp$/.test(image.file) || !image.alt || !image.credit || !image.license ||
          !Number.isInteger(image.width) || !Number.isInteger(image.height) || Math.min(image.width, image.height) < 1 ||
          new URL(image.source).protocol !== 'https:' || new URL(image.licenseUrl).protocol !== 'https:') throw Error('Invalid image on ' + row.date);
      media.add(image.file);
    }
  }
  const files = fs.readdirSync(path.join(__dirname, 'media'));
  if (people.size !== 7 || models.size !== 7 || media.size !== 21 || files.length !== media.size || files.some(f => !media.has(f)))
    throw Error('Expected seven distinct people, models, and three source images per day');
  return rows;
}

module.exports = {loadEditions, renderEdition};
