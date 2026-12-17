import { onPage } from './site-data.ts';
import { arrows, labels, checkSheet } from '../lib/perfectpixel.js';

const press = (button, value) => button.setAttribute('aria-pressed', String(value));

onPage('[data-perfectpixel]', root => {
  if (root.hasAttribute('data-ready')) return;
  const $ = id => root.querySelector('#' + id);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const thumbs = Array.from(root.querySelectorAll('.thumb'));
  const buttons = Array.from(root.querySelectorAll('[data-dir]'));
  const lifetime = new AbortController();
  const { signal } = lifetime;

  // Both cuts take 600 ms. Keep the selected frame still when stepping.
  let current = 0, length = 6, playing = !still, slow = false, dark = false, timer;
  function render() {
    $('actor').src = thumbs[current].firstElementChild.src;
    $('count').textContent = '0' + (current + 1) + ' / 0' + length;
    $('pause').textContent = playing ? '暂停' : '播放';
    $('pause').setAttribute('aria-label', playing ? '暂停原始样片' : '播放原始样片');
    thumbs.forEach((t, n) => {
      press(t, n === current);
      t.disabled = n >= length;
    });
  }

  function clock() {
    const duration = (slow ? 1200 : 600) / length;
    $('modeText').textContent = '每帧 ' + duration + ' 毫秒。' + (length === 6
      ? '留意迈开步子的瞬间，脚有没有短暂停住？'
      : '第 5 帧直接接回第 1 帧，留意换脚会不会太快。');
    clearInterval(timer);
    render();
    if (playing && !document.hidden) timer = setInterval(() => {
      current = (current + 1) % length;
      render();
    }, duration);
  }

  function choose(n) {
    length = n;
    current = 0;
    playing = true;
    press($('base'), n === 6);
    press($('trim'), n === 5);
    clock();
  }
  $('base').onclick = () => choose(6);
  $('trim').onclick = () => choose(5);
  thumbs.forEach((b, i) => b.onclick = () => { playing = false; current = i; clock(); });
  $('pause').onclick = () => { playing = !playing; clock(); };
  $('step').onclick = () => { current = (current + 1) % length; playing = false; clock(); };
  $('slow').onclick = () => {
    slow = !slow;
    press($('slow'), slow);
    $('original').querySelector('.unit').textContent = slow ? '1.2 s / 圈' : '0.6 s / 圈';
    clock();
  };
  $('bg').onclick = () => {
    dark = !dark;
    press($('bg'), dark);
    $('bg').textContent = dark ? '浅色底' : '深色底';
    $('actor').parentElement.classList.toggle('dark', dark);
  };
  clock();

  let turn = 6, pose = 0, walking = !still, turnTimer;
  function showPose() {
    $('hero').style.backgroundPosition = (pose * 20) + '% ' + (turn * 100 / 7) + '%';
  }
  function point(d) {
    turn = d;
    const mirrored = d >= 5, fixed = $('fix').checked, label = labels[d];
    const sprite = fixed ? 'var(--sprite)' : 'var(--mirror)';
    $('hero').style.backgroundImage = sprite;
    $('hero').setAttribute('aria-label', '朝' + label + '走的小邮差' + (mirrored && !fixed ? '，帽徽左右颠倒' : ''));
    $('orientation').textContent = arrows[d] + ' ' + label;
    $('kind').textContent = mirrored ? (fixed ? '已校正帽徽' : '镜像示范') : '原始方向示范';
    let tip;
    if (mirrored) tip = fixed
      ? 'F 已经恢复正写。此处切换的是本站预先绘制的两套帧，只改了帽徽。'
      : '现在朝' + label + '。点 ' + arrows[8-d] + ' 再点 ' + arrows[d] + '，看看 F 的横线朝哪边。勾选上方选项，查看修正后的效果。';
    else if (d === 4) tip = '这是朝上的背面。看完背包，再点 ↗ 和 ↖ 看帽徽是否翻转。';
    else if (d === 0) tip = '这是朝下的正面，PerfectPixel 会把这一组动作作为其他方向的参考。试试右边和左边。';
    else tip = '现在朝' + label + '。点 ' + arrows[8-d] + ' 对照另一侧，看看帽徽有没有反过来。';
    $('turnTip').textContent = tip;
    for (const b of buttons) {
      press(b, Number(b.dataset.dir) === turn);
      b.firstElementChild.style.backgroundImage = sprite;
    }
    showPose();
  }
  function animate() {
    clearInterval(turnTimer);
    $('freeze').textContent = walking ? '暂停走动' : '继续走动';
    if (walking && !document.hidden) turnTimer = setInterval(() => {
      pose = (pose + 1) % 6;
      showPose();
    }, 100);
  }
  buttons.forEach(b => b.onclick = () => point(Number(b.dataset.dir)));
  $('fix').onchange = () => point(turn);
  $('freeze').onclick = () => { walking = !walking; animate(); };
  point(6);
  animate();

  for (const button of root.querySelectorAll('[data-copy]')) {
    const old = button.textContent;
    button.onclick = async () => {
      const target = $(button.dataset.copy);
      let success = false;
      try {
        await navigator.clipboard.writeText(target.textContent);
        success = true;
      } catch {
        const range = document.createRange();
        range.selectNodeContents(target);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        try { success = document.execCommand('copy'); } catch {}
        if (success) selection.removeAllRanges();
      }
      button.textContent = success ? '已复制' : '已选中，可手动复制';
      setTimeout(() => button.textContent = old, 2000);
    };
  }

  let seq = 0, ticker;
  const result = $('result');
  function clear() {
    ++seq;
    clearInterval(ticker);
    result.replaceChildren();
  }
  function message(s) {
    clear();
    line(result, 'p', s, 'notice');
  }
  function preview(data, img, name) {
    const { stem, clips, notes, total } = checkSheet(data, img.naturalWidth, img.naturalHeight, name);
    clear();
    line(result, 'strong', stem + '　·　可读 ' + clips.length + ' / 8 个方向　·　' + total + ' 个帧位');
    line(result, 'p', notes.length ? notes.slice(0, 12).join('\n') :
      '图集尺寸、方向和切片边界检查通过。请继续目视检查空帧、色边和镜像。', notes.length ? 'notice' : '');
    if (!clips.length) return;
    const grid = line(result, 'div', '', 'clips');
    const paint = clips.map(clip => makePlayer(grid, clip, img));
    let live = !still, elapsed = 0, stamp = performance.now();
    const toggle = line(grid, 'button', live ? '暂停预览' : '播放预览');
    toggle.type = 'button';
    toggle.onclick = () => {
      live = !live;
      stamp = performance.now();
      toggle.textContent = live ? '暂停预览' : '播放预览';
      playClips();
    };
    const close = line(grid, 'button', '清除预览');
    close.type = 'button';
    close.onclick = clear;
    paint.forEach(f => f(0));
    function playClips() {
      clearInterval(ticker);
      if (!live) return;
      ticker = setInterval(() => {
        const now = performance.now();
        if (!document.hidden) {
          elapsed += now - stamp;
          paint.forEach(f => f(elapsed));
        }
        stamp = now;
      }, 40);
    }
    playClips();
  }

  $('openFiles').onclick = () => $('localFiles').click();
  $('example').onclick = async () => {
    const id = ++seq;
    try {
      const png = root.querySelector('a[download$=".png"]');
      const manifest = root.querySelector('a[download$=".json"]');
      const [sample, response] = await Promise.all([loadImage(png.href), fetch(manifest.href, { signal })]);
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id === seq) preview(data, sample, png.download);
    } catch {
      if (id === seq) message('示例未能读取，请刷新后再试。');
    }
  };
  $('localFiles').onchange = async e => {
    const files = Array.from(e.target.files), id = ++seq;
    e.target.value = '';
    const png = files.find(f => /\.png$/i.test(f.name));
    const json = files.find(f => /\.json$/i.test(f.name));
    if (files.length !== 2 || !png || !json) return message('请同时选择两个文件，一张 PNG 和一份 manifest JSON。');
    if (png.size > 32 * 1024 * 1024 || json.size > 4 * 1024 * 1024) {
      return message('本页只预览 32 MB 以内的 PNG 和 4 MB 以内的 JSON。');
    }
    let url;
    try {
      const header = new DataView(await png.slice(0, 24).arrayBuffer());
      if (header.byteLength < 24 || header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a) {
        throw Error('图片格式无效，请选择 PNG 文件。');
      }
      if (header.getUint32(16) * header.getUint32(20) > 32 * 1024 * 1024) {
        throw Error('这张图集超过本页 3200 万像素的预览上限，请只导出走路动作后再试。');
      }
      const data = JSON.parse(await json.text());
      url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      const img = await loadImage(url);
      if (id === seq) preview(data, img, png.name);
    } catch (err) {
      if (id === seq) message(err instanceof SyntaxError ? '清单不是有效的 JSON 文件。' : err.message);
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  };

  document.addEventListener('visibilitychange', () => { clock(); animate(); }, { signal });
  document.addEventListener('astro:before-swap', () => {
    lifetime.abort();
    clearInterval(timer);
    clearInterval(turnTimer);
    clear();
  }, { once: true });
  root.setAttribute('data-ready', '');
});

function line(parent, tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}

function makePlayer(grid, clip, img) {
  const div = line(grid, 'div', '');
  const canvas = line(div, 'canvas', '');
  canvas.width = canvas.height = 128;
  canvas.setAttribute('aria-label', clip.label + '向行走预览');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  line(div, 'span', clip.label + ' · ' + clip.rects.length + ' 帧');
  return ms => {
    const r = clip.rects[Math.floor(ms * clip.fps / 1000) % clip.rects.length];
    const ratio = Math.min(128 / r.w, 128 / r.h);
    const w = Math.round(r.w * ratio), h = Math.round(r.h * ratio);
    ctx.clearRect(0, 0, 128, 128);
    ctx.drawImage(img, r.x, r.y, r.w, r.h, Math.floor((128 - w) / 2), Math.floor((128 - h) / 2), w, h);
  };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error('图片未能读取，请选一张有效的 PNG。'));
    img.src = url;
  });
}
