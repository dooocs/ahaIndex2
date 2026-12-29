// Project-agnostic browser UI & visual quality inspector.
// Zero framework dependencies: runs inside Playwright, Puppeteer, or raw Chrome
// DevTools Protocol (see scripts/lib/cdp-lite.mjs) across any web project.
//
// Audited categories:
//   - contrast: WCAG 2.1 AA across any CSS Color 4/5 syntax (including oklch /
//     color-mix via 1x1 Canvas rasterization), CSS gradients (worst-stop),
//     background-image URLs & hero <img> overlays (Canvas pixel quantile
//     sampling), form <input>/<textarea>/<select> + ::placeholder, SVG <text>,
//     and interactive :hover states.
//   - overflow: unintended document horizontal overflow.
//   - clipping: fixed/overflow:hidden controls chopping visible labels without ellipsis.
//   - obstruction: clickable controls covered at their center by non-sticky layers.
//   - media: broken images, missing alt, stretched aspect ratio, collapsed
//     sliver containers, >2x blurry upscaled hero/card images, primary visual & og:image.
//   - svg: <text> escaping viewBox, overflowing enclosing <rect>, or colliding with sibling <text>.

/**
 * Self-contained function executed inside the browser page context.
 * Keep free of outer closures so it can be serialized via Function.prototype.toString().
 */
export async function inPageAudit(options = {}) {
  const {
    requireCover = false,
    stickyAllowSelector = 'header, nav, .masthead, .blog-toc-mobile, [data-ui-sticky]',
    hoverRootSelector = '',
  } = options;

  const problems = [];
  const push = (category, message) => problems.push({ category, message });

  let freezeStyle = null;
  if (!document.getElementById('__ui_no_transition__')) {
    freezeStyle = document.createElement('style');
    freezeStyle.setAttribute('data-ui-audit-freeze', '1');
    freezeStyle.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
    (document.head || document.documentElement).appendChild(freezeStyle);
    void document.documentElement.offsetHeight;
  }

  try {
  if (!hoverRootSelector) {
    await document.fonts.ready;
    const closedDetails = el => {
      for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) {
        const summary = d.querySelector(':scope > summary');
        if (!summary || !summary.contains(el)) return true;
      }
      return false;
    };
    const pendingImgs = [...document.images].filter(img => !img.closest('[hidden]') && !closedDetails(img));
    for (const img of pendingImgs) {
      if (img.loading === 'lazy') img.loading = 'eager';
    }
    await Promise.all(pendingImgs.map(img =>
      img.complete ? null : new Promise(resolve => {
        const done = () => { clearTimeout(timer); resolve(); };
        const timer = setTimeout(done, 5000);
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }),
    ));
  }

  // 1x1 Canvas rasterizer converts any valid CSS Color 4/5 value (rgb, hsl, oklch, color-mix, etc.) to sRGB bytes.
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const colorCache = new Map();

  const parseColor = raw => {
    if (!raw) return null;
    const key = raw.trim();
    if (!key || key === 'none') return null;
    if (key === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    if (colorCache.has(key)) return colorCache.get(key);
    if (typeof CSS !== 'undefined' && CSS.supports && !CSS.supports('color', key)) {
      colorCache.set(key, null);
      return null;
    }
    colorCtx.clearRect(0, 0, 1, 1);
    colorCtx.fillStyle = 'rgba(0,0,0,0)';
    colorCtx.fillStyle = key;
    colorCtx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = colorCtx.getImageData(0, 0, 1, 1).data;
    const parsed = { r, g, b, a: a / 255 };
    colorCache.set(key, parsed);
    return parsed;
  };

  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = k => (top[k] * top.a + bottom[k] * bottom.a * (1 - top.a)) / a;
    return { r: mix('r'), g: mix('g'), b: mix('b'), a };
  };

  const lum = ({ r, g, b }) => {
    const f = v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };

  const ratio = (a, b) => {
    const l1 = lum(a);
    const l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const boundExtrema = list => {
    if (list.length <= 2) return list;
    const sorted = [...list].sort((x, y) => lum(x) - lum(y));
    return [sorted[0], sorted[sorted.length - 1]];
  };

  // Sample 15th/85th luminance quantiles of an image inside `targetRect` rendered into `hostRect`.
  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  const urlImgCache = new Map();

  const loadSameOriginImage = async url => {
    if (urlImgCache.has(url)) return urlImgCache.get(url);
    const promise = new Promise(resolve => {
      try {
        const u = new URL(url, location.href);
        if (u.origin !== location.origin && u.protocol !== 'data:') {
          resolve(null);
          return;
        }
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = u.href;
      } catch {
        resolve(null);
      }
    });
    urlImgCache.set(url, promise);
    return promise;
  };

  const sampleImageRegion = (imgSource, natW, natH, hostRect, targetRect, fitMode = 'cover') => {
    if (!natW || !natH || hostRect.width < 2 || hostRect.height < 2) return null;
    const W = 48;
    const H = 48;
    sampleCanvas.width = W;
    sampleCanvas.height = H;
    sampleCtx.clearRect(0, 0, W, H);

    // Compute source rect inside hostRect according to object-fit / background-size.
    let drawW = hostRect.width;
    let drawH = hostRect.height;
    let offX = 0;
    let offY = 0;
    if (fitMode === 'cover' || fitMode === 'contain') {
      const scale = fitMode === 'cover'
        ? Math.max(hostRect.width / natW, hostRect.height / natH)
        : Math.min(hostRect.width / natW, hostRect.height / natH);
      drawW = natW * scale;
      drawH = natH * scale;
      offX = (hostRect.width - drawW) / 2;
      offY = (hostRect.height - drawH) / 2;
    }

    const ix0 = Math.max(hostRect.left, targetRect.left);
    const iy0 = Math.max(hostRect.top, targetRect.top);
    const ix1 = Math.min(hostRect.right, targetRect.right);
    const iy1 = Math.min(hostRect.bottom, targetRect.bottom);
    if (ix1 <= ix0 + 1 || iy1 <= iy0 + 1) return null;

    const sx = ((ix0 - hostRect.left - offX) / drawW) * natW;
    const sy = ((iy0 - hostRect.top - offY) / drawH) * natH;
    const sw = ((ix1 - ix0) / drawW) * natW;
    const sh = ((iy1 - iy0) / drawH) * natH;

    try {
      sampleCtx.drawImage(
        imgSource,
        Math.max(0, sx),
        Math.max(0, sy),
        Math.max(1, Math.min(natW, sw)),
        Math.max(1, Math.min(natH, sh)),
        0,
        0,
        W,
        H,
      );
      const data = sampleCtx.getImageData(0, 0, W, H).data;
      const pixels = [];
      for (let i = 0; i < data.length; i += 16) {
        const a = data[i + 3] / 255;
        if (a > 0.05) pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2], a });
      }
      if (!pixels.length) return null;
      pixels.sort((p, q) => lum(p) - lum(q));
      const lo = pixels[Math.floor(pixels.length * 0.15)];
      const hi = pixels[Math.floor(pixels.length * 0.85)];
      return [lo, hi];
    } catch {
      return null;
    }
  };

  const extractGradientStops = bgImage => {
    const tokenRe = /(?:rgba?|hsla?|oklch|oklab|lch|lab|hwb|color|color-mix)\([^()]*(?:\([^()]*\)[^()]*)*\)|#[0-9a-fA-F]{3,8}\b|\b[a-zA-Z]+\b/g;
    const stops = [];
    for (const m of bgImage.matchAll(tokenRe)) {
      const tok = m[0];
      if (/^(?:linear|radial|conic|repeating|gradient|to|at|in|from|deg|rad|turn|px|em|rem|vh|vw|circle|ellipse|closest|farthest|side|corner|srgb|oklch|oklab|hsl|hwb|longer|shorter|increasing|decreasing|hue)$/i.test(tok)) {
        continue;
      }
      const c = parseColor(tok);
      if (c) stops.push(c);
    }
    return stops;
  };

  const inClosedDetails = el => {
    for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) {
      const summary = d.querySelector(':scope > summary');
      if (!summary || !summary.contains(el)) return true;
    }
    return false;
  };

  const effectiveOpacity = el => {
    let alpha = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.display === 'none' || s.visibility === 'hidden') return 0;
      alpha *= Number(s.opacity);
      if (alpha <= 0.05) return 0;
    }
    return alpha;
  };

  const visible = el => {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('[hidden], .sr-only, .visually-hidden, template') || inClosedDetails(el)) return false;
    if (effectiveOpacity(el) <= 0.05) return false;
    const box = el.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };

  const label = el => {
    const cls = el.className && typeof el.className === 'string'
      ? '.' + el.className.trim().split(/\s+/)[0]
      : '';
    const rawText = (el.textContent || el.getAttribute?.('placeholder') || el.getAttribute?.('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls} "${rawText}"`;
  };

  // Returns candidate opaque RGB backdrops behind `el` (handles solid colors, alpha layers, gradients, bg URLs, and underlying <img> overlays).
  const backdrops = async el => {
    const targetRect = el.getBoundingClientRect();
    const chain = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      chain.push(node);
    }
    chain.reverse(); // html -> ... -> el

    let candidates = [{ r: 255, g: 255, b: 255, a: 1 }];

    // Check if an absolutely/relatively positioned <img> sits visually underneath `el`.
    const cx = targetRect.left + targetRect.width / 2;
    const cy = targetRect.top + targetRect.height / 2;
    let underImg = null;
    if (cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight) {
      const stack = document.elementsFromPoint(cx, cy);
      const selfIdx = stack.findIndex(n => el.contains(n) || n.contains(el));
      if (selfIdx >= 0) {
        for (let i = selfIdx + 1; i < stack.length; i++) {
          if (stack[i].tagName === 'IMG' && stack[i].complete && stack[i].naturalWidth > 0) {
            underImg = stack[i];
            break;
          }
        }
      }
    }

    let underImgApplied = false;
    for (const node of chain) {
      // Once we pass the common container of an underlying <img>, inject its sampled pixels below subsequent scrim layers.
      if (underImg && !underImgApplied && node.contains(underImg)) {
        // Wait until we step into the branch above underImg (so container bg is below underImg, scrims inside are above).
      } else if (underImg && !underImgApplied && !node.contains(underImg)) {
        underImgApplied = true;
        const fit = getComputedStyle(underImg).objectFit || 'fill';
        const sampled = sampleImageRegion(underImg, underImg.naturalWidth, underImg.naturalHeight, underImg.getBoundingClientRect(), targetRect, fit);
        if (sampled) {
          candidates = boundExtrema(sampled.flatMap(px => candidates.map(base => over(px, base))));
        }
      }

      const style = getComputedStyle(node);
      const bg = parseColor(style.backgroundColor);
      if (bg && bg.a > 0) {
        candidates = candidates.map(base => over(bg, base));
      }

      const bgImg = style.backgroundImage;
      if (bgImg && bgImg !== 'none') {
        const urlMatch = bgImg.match(/url\(["']?([^"')]+)["']?\)/);
        if (urlMatch && !urlMatch[1].startsWith('data:image/svg+xml')) {
          const loaded = await loadSameOriginImage(urlMatch[1]);
          if (loaded) {
            const bgSize = style.backgroundSize;
            const fit = bgSize === 'contain' ? 'contain' : bgSize === 'cover' ? 'cover' : 'fill';
            const sampled = sampleImageRegion(loaded, loaded.naturalWidth, loaded.naturalHeight, node.getBoundingClientRect(), targetRect, fit);
            if (sampled) {
              candidates = boundExtrema(sampled.flatMap(px => candidates.map(base => over(px, base))));
            }
          }
        }
        if (bgImg.includes('gradient(')) {
          const stops = extractGradientStops(bgImg);
          if (stops.length > 0) {
            candidates = boundExtrema(stops.flatMap(stop => candidates.map(base => over(stop, base))));
          }
        }
      }
    }

    if (underImg && !underImgApplied) {
      const fit = getComputedStyle(underImg).objectFit || 'fill';
      const sampled = sampleImageRegion(underImg, underImg.naturalWidth, underImg.naturalHeight, underImg.getBoundingClientRect(), targetRect, fit);
      if (sampled) {
        candidates = boundExtrema(sampled.flatMap(px => candidates.map(base => over(px, base))));
      }
    }

    return boundExtrema(candidates);
  };

  const worstContrast = (fg, alpha, bgs) => {
    let worst = Infinity;
    for (const bg of bgs) {
      const solidFg = over({ ...fg, a: fg.a * alpha }, bg);
      worst = Math.min(worst, ratio(solidFg, bg));
    }
    return worst;
  };

  // WCAG 2.1 SC 1.4.3: pure decorative punctuation dividers explicitly hidden from assistive tech have no text contrast requirement.
  const isPureDecorativeDivider = (el, trimmed) =>
    /^[/|·•—–›»→\\-]+$/.test(trimmed) &&
    Boolean(el.closest('[aria-hidden="true"], [role="presentation"], [role="none"]'));

  // 1. HTML text contrast (also serves full-engine :hover subtree probing when hoverRootSelector is set)
  const walkRoot = hoverRootSelector ? document.querySelector(hoverRootSelector) : document.body;
  if (!walkRoot) return problems;
  const seen = new Set();
  const walker = document.createTreeWalker(walkRoot, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const trimmed = text.nodeValue.trim();
    if (!trimmed) continue;
    const el = text.parentElement;
    if (!el || seen.has(el) || el.closest('svg, script, style, noscript, option, optgroup, [hidden]') || !visible(el)) continue;
    seen.add(el);
    if (el.closest(':disabled, [aria-disabled="true"]')) continue;
    if (isPureDecorativeDivider(el, trimmed)) continue;
    const style = getComputedStyle(el);
    const fg = parseColor(style.color);
    if (!fg) continue;
    const bgs = await backdrops(el);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const got = worstContrast(fg, effectiveOpacity(el), bgs);
    const prefix = hoverRootSelector ? 'hover contrast' : 'contrast';
    if (got < need) push('contrast', `${prefix} ${got.toFixed(2)}:1 < ${need} on ${label(el)}`);
  }
  if (hoverRootSelector) return problems;

  // 2. Form control value & ::placeholder contrast
  for (const ctrl of document.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select')) {
    if (!visible(ctrl) || ctrl.closest(':disabled, [aria-disabled="true"]')) continue;
    const style = getComputedStyle(ctrl);
    const bgs = await backdrops(ctrl);
    const op = effectiveOpacity(ctrl);
    const hasValue = typeof ctrl.value === 'string' && ctrl.value.trim().length > 0;
    if (hasValue || ctrl.tagName === 'SELECT') {
      const fg = parseColor(style.color);
      if (fg) {
        const got = worstContrast(fg, op, bgs);
        if (got < 4.5) push('contrast', `input contrast ${got.toFixed(2)}:1 < 4.5 on ${label(ctrl)}`);
      }
    }
    const phText = ctrl.getAttribute('placeholder');
    if (phText && phText.trim()) {
      const phStyle = getComputedStyle(ctrl, '::placeholder');
      const phFg = parseColor(phStyle.color);
      if (phFg) {
        const phAlpha = op * (Number.isFinite(Number(phStyle.opacity)) ? Number(phStyle.opacity) : 1);
        const got = worstContrast(phFg, phAlpha, bgs);
        if (got < 3.0) push('contrast', `placeholder contrast ${got.toFixed(2)}:1 < 3 on ${label(ctrl)}`);
      }
    }
  }

  // 3. Document horizontal overflow
  if (document.documentElement.scrollWidth > innerWidth + 1) {
    push('overflow', `horizontal overflow ${document.documentElement.scrollWidth} > ${innerWidth}`);
  }

  // 4. Unintentional local text clipping inside buttons, pills, tabs, and badges
  for (const el of document.querySelectorAll('button, a.button, a.solid, [role="button"], [role="tab"], .badge, .story-tag, .bookmark-pill')) {
    if (!visible(el) || !(el.textContent || '').trim()) continue;
    if (el.hasAttribute('data-allow-clip')) continue;
    const style = getComputedStyle(el);
    const clipsX = (style.overflowX === 'hidden' || style.overflowX === 'clip') && style.textOverflow !== 'ellipsis';
    const clipsY = (style.overflowY === 'hidden' || style.overflowY === 'clip') && (!style.webkitLineClamp || style.webkitLineClamp === 'none');
    if (clipsX && el.scrollWidth > el.clientWidth + 3) {
      push('clipping', `text clipped horizontally (${el.scrollWidth} > ${el.clientWidth}) on ${label(el)}`);
    } else if (clipsY && el.scrollHeight > el.clientHeight + 4) {
      push('clipping', `text clipped vertically (${el.scrollHeight} > ${el.clientHeight}) on ${label(el)}`);
    }
  }

  // 5. Obstructed interactive controls (controls outside an active top-layer :modal dialog are natively inert)
  const activeModal = document.querySelector('dialog:modal');
  for (const el of document.querySelectorAll('button, a[href], summary, [role="button"], input:not([type="hidden"]), select, textarea')) {
    if (activeModal && !activeModal.contains(el)) continue;
    if (!visible(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= innerHeight || box.right <= 0 || box.left >= innerWidth) continue;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    if (cx < 0 || cx >= innerWidth || cy < 0 || cy >= innerHeight) continue;
    const hit = document.elementFromPoint(cx, cy);
    if (hit && !el.contains(hit) && !hit.contains(el) && !(stickyAllowSelector && hit.closest(stickyAllowSelector))) {
      // Allow <label> wrapping or associated with an <input>.
      if (hit.tagName === 'LABEL' && (hit.contains(el) || (el.id && hit.htmlFor === el.id))) continue;
      push('obstruction', `control covered by ${label(hit)}: ${label(el)}`);
    }
  }

  // 6. Media & image integrity
  const images = [...document.images].filter(visible);
  for (const img of images) {
    const src = img.currentSrc || img.src;
    if (!img.complete || img.naturalWidth === 0) {
      push('media', `broken image ${src}`);
      continue;
    }
    if (img.getAttribute('alt') === null) push('media', `image without alt ${src}`);
    const box = img.getBoundingClientRect();
    const style = getComputedStyle(img);
    const natRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = box.width / box.height;
    const drift = Math.abs(boxRatio - natRatio) / natRatio;
    if (style.objectFit === 'fill' && drift > 0.12) {
      push('media', `distorted image (${box.width.toFixed(0)}x${box.height.toFixed(0)} vs ${img.naturalWidth}x${img.naturalHeight}) ${src}`);
    }
    const isSliver = (box.width >= 120 && box.height < 24) || (box.height >= 120 && box.width < 24);
    if (img.naturalWidth >= 400 && img.naturalHeight >= 240 && (isSliver || boxRatio / natRatio > 4.2 || natRatio / boxRatio > 4.2)) {
      push('media', `collapsed image container (${box.width.toFixed(0)}x${box.height.toFixed(0)}) ${src}`);
    }
    const pixelated = style.imageRendering === 'pixelated' || style.imageRendering === 'crisp-edges';
    if (!pixelated && !src.endsWith('.svg') && box.width >= 240 && img.naturalWidth < box.width * 0.5) {
      push('media', `low-res upscaled image (${img.naturalWidth}px natural < ${box.width.toFixed(0)}px rendered) ${src}`);
    }
  }
  if (requireCover) {
    if (!images.some(img => img.complete && img.naturalWidth >= 1200)) {
      push('media', 'missing primary visual (>=1200px wide image)');
    }
    if (!document.querySelector('meta[property="og:image"]')?.content) {
      push('media', 'missing og:image');
    }
  }

  // 7. SVG internal quality: contrast, viewBox fit, enclosing <rect> fit, and sibling <text> overlap
  for (const svg of document.querySelectorAll('svg')) {
    const vb = svg.viewBox?.baseVal;
    if (!vb || !vb.width || !vb.height || !visible(svg)) continue;
    const svgBox = svg.getBoundingClientRect();
    const scale = svgBox.width / vb.width;
    const svgBgs = await backdrops(svg);

    // Collect <rect>s and <text>s in document order for painter's-algorithm compositing.
    const allNodes = [...svg.querySelectorAll('rect, text')].filter(n => !n.closest('defs, clipPath, mask, symbol, [hidden]'));
    const rectsSeen = [];
    const textEntries = [];

    for (const node of allNodes) {
      if (node.tagName.toLowerCase() === 'rect') {
        const w = Number(node.getAttribute('width') || 0);
        const h = Number(node.getAttribute('height') || 0);
        if (w <= 0 || h <= 0) continue;
        const s = getComputedStyle(node);
        if (s.display === 'none' || s.visibility === 'hidden') continue;
        const fill = parseColor(s.fill);
        const fillOp = Number.isFinite(Number(s.fillOpacity)) ? Number(s.fillOpacity) : 1;
        rectsSeen.push({
          x: Number(node.getAttribute('x') || 0),
          y: Number(node.getAttribute('y') || 0),
          w,
          h,
          fill: fill ? { ...fill, a: fill.a * fillOp * effectiveOpacity(node) } : null,
        });
        continue;
      }

      const raw = (node.textContent || '').trim();
      if (!raw || !visible(node)) continue;
      let box;
      try {
        box = node.getBBox();
      } catch {
        continue;
      }
      if (!box || box.width <= 0.5 || box.height <= 0.5) continue;
      const snippet = raw.replace(/\s+/g, ' ').slice(0, 26);

      // 7a. Outer viewBox fit
      if (box.x < vb.x - 1.5 || box.y < vb.y - 1.5 || box.x + box.width > vb.x + vb.width + 1.5 || box.y + box.height > vb.y + vb.height + 1.5) {
        push('svg', `svg text outside viewBox: "${snippet}"`);
      }

      // 7b. Enclosing card/box <rect> fit & contrast backdrop (match by anchor point so wide overflowing text still binds to its box)
      const s = getComputedStyle(node);
      const anchor = node.getAttribute('text-anchor') || s.textAnchor || 'start';
      const attrX = node.getAttribute('x');
      const ax = attrX !== null && attrX !== ''
        ? Number(attrX.trim().split(/[\s,]+/)[0])
        : (anchor === 'middle' ? box.x + box.width / 2 : anchor === 'end' ? box.x + box.width : box.x);
      const cy = box.y + box.height / 2;
      const covering = rectsSeen.filter(r => ax >= r.x - 1 && ax <= r.x + r.w + 1 && cy >= r.y - 1 && cy <= r.y + r.h + 1);

      const cardRects = covering.filter(r => r.w >= 36 && r.h >= 24 && r.w < vb.width * 0.94);
      if (cardRects.length > 0) {
        const inner = cardRects.reduce((best, r) => (r.w * r.h < best.w * best.h ? r : best));
        if (box.x < inner.x - 5 || box.x + box.width > inner.x + inner.w + 5) {
          push('svg', `svg text overflows enclosing box (${box.width.toFixed(1)}px in ${inner.w}px rect): "${snippet}"`);
        }
      }

      const fg = parseColor(s.fill);
      if (fg && fg.a > 0.05) {
        let bgs = svgBgs;
        for (const r of covering) {
          if (r.fill && r.fill.a > 0) bgs = bgs.map(base => over(r.fill, base));
        }
        const fillOp = Number.isFinite(Number(s.fillOpacity)) ? Number(s.fillOpacity) : 1;
        const renderedPx = parseFloat(s.fontSize || '12') * scale;
        const large = renderedPx >= 24 || (renderedPx >= 18.66 && Number(s.fontWeight) >= 700);
        const need = large ? 3 : 4.5;
        const got = worstContrast(fg, fillOp * effectiveOpacity(node), bgs);
        if (got < need) push('contrast', `svg text contrast ${got.toFixed(2)}:1 < ${need}: "${snippet}"`);
      }

      textEntries.push({ node, box, snippet });
    }

    // 7c. Sibling <text> overlap check
    for (let i = 0; i < textEntries.length; i++) {
      for (let j = i + 1; j < textEntries.length; j++) {
        const a = textEntries[i];
        const b = textEntries[j];
        if (a.node.contains(b.node) || b.node.contains(a.node)) continue;
        const padX = 1.5;
        const padY = Math.min(a.box.height, b.box.height) * 0.18;
        const x0 = Math.max(a.box.x + padX, b.box.x + padX);
        const y0 = Math.max(a.box.y + padY, b.box.y + padY);
        const x1 = Math.min(a.box.x + a.box.width - padX, b.box.x + b.box.width - padX);
        const y1 = Math.min(a.box.y + a.box.height - padY, b.box.y + b.box.height - padY);
        if (x1 > x0 + 2 && y1 > y0 + 2) {
          const inter = (x1 - x0) * (y1 - y0);
          const minArea = Math.min(a.box.width * a.box.height, b.box.width * b.box.height);
          if (minArea > 0 && inter / minArea > 0.28) {
            push('svg', `svg text overlap between "${a.snippet}" and "${b.snippet}"`);
          }
        }
      }
    }
  }

  // 8. Layout geometry: structural grid/container track blowout & crushed narrow prose columns
  for (const container of document.querySelectorAll('.layout, main, .main-col, .side-col')) {
    if (!visible(container)) continue;
    const cs = getComputedStyle(container);
    if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'hidden' || cs.overflowX === 'clip') continue;
    const cBox = container.getBoundingClientRect();
    for (const child of container.children) {
      if (!visible(child)) continue;
      const chStyle = getComputedStyle(child);
      if (chStyle.position === 'fixed' || chStyle.position === 'absolute') continue;
      const chBox = child.getBoundingClientRect();
      if (chBox.right > cBox.right + 4 || chBox.left < cBox.left - 4) {
        push(
          'layout',
          `container track overflow (${Math.round(chBox.left)}..${Math.round(chBox.right)} outside ${Math.round(cBox.left)}..${Math.round(cBox.right)}) on ${label(child)}`,
        );
      }
    }
  }

  for (const el of document.querySelectorAll('p, dd, li, blockquote, h1, h2, h3, h4')) {
    if (!visible(el)) continue;
    const compact = (el.textContent || '').trim().replace(/\s+/g, '');
    if (compact.length < 18) continue;
    const s = getComputedStyle(el);
    if (s.writingMode && !s.writingMode.startsWith('horizontal')) continue;
    const box = el.getBoundingClientRect();
    const lineH = parseFloat(s.lineHeight) || (parseFloat(s.fontSize) || 14) * 1.4;
    if (box.width < 84 && box.height >= lineH * 3.5 && box.height > box.width * 2.2) {
      push('layout', `crushed narrow text column (${box.width.toFixed(0)}x${box.height.toFixed(0)}px) on ${label(el)}`);
    }
  }

  return problems;
  } finally {
    freezeStyle?.remove();
  }
}

/** Pre-loads fonts and active (non-hidden, non-closed-details) lazy images before auditing. */
export async function preparePageForAudit() {
  await document.fonts.ready;
  const closed = el => {
    for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) {
      const summary = d.querySelector(':scope > summary');
      if (!summary || !summary.contains(el)) return true;
    }
    return false;
  };
  const activeImages = [...document.images].filter(img => !img.closest('[hidden]') && !closed(img));
  for (const img of activeImages) {
    if (img.loading === 'lazy') img.loading = 'eager';
  }
  await Promise.all(activeImages.map(img =>
    img.complete ? null : new Promise(resolve => {
      const done = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(done, 5000);
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }),
  ));
}

function markHoverProbeTargets() {
  const seenSig = new Set();
  const targets = [];
  let idx = 0;
  for (const el of document.querySelectorAll('button, a.button, a.solid, [role="button"], [role="tab"]')) {
    if (el.closest('[hidden], details:not([open]), :disabled, [aria-disabled="true"]')) continue;
    const s = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) <= 0.05) continue;
    if (b.width < 4 || b.height < 4 || b.bottom <= 0 || b.top >= innerHeight) continue;
    if (!(el.textContent || '').trim()) continue;
    const sig = `${el.tagName}:${typeof el.className === 'string' ? el.className.trim() : ''}:${el.getAttribute('aria-pressed') || ''}`;
    if (seenSig.has(sig)) continue;
    seenSig.add(sig);
    const attr = `hover-probe-${idx++}`;
    el.setAttribute('data-ui-probe', attr);
    targets.push(`[data-ui-probe="${attr}"]`);
    if (targets.length >= 24) break;
  }
  if (targets.length > 0) {
    const st = document.createElement('style');
    st.id = '__ui_no_transition__';
    st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
    document.head.appendChild(st);
  }
  return targets;
}

function clearHoverProbeTargets() {
  document.getElementById('__ui_no_transition__')?.remove();
  for (const el of document.querySelectorAll('[data-ui-probe]')) el.removeAttribute('data-ui-probe');
}

/**
 * Full Playwright page audit (DOM + Canvas + optional desktop :hover state probe).
 * Returns `{ problems: Array<{category, message}>, messages: string[] }`.
 */
export async function auditPlaywrightPage(page, options = {}) {
  const { requireCover = false, probeHover = true } = options;
  await page.evaluate(preparePageForAudit);
  const problems = await page.evaluate(inPageAudit, { requireCover, stickyAllowSelector: options.stickyAllowSelector });

  const vp = page.viewportSize();
  if (probeHover && vp && vp.width >= 900) {
    const probeSelectors = await page.evaluate(markHoverProbeTargets);
    try {
      for (const sel of probeSelectors) {
        try {
          await page.locator(sel).hover({ timeout: 1500 });
          const hoverProbs = await page.evaluate(inPageAudit, { hoverRootSelector: sel });
          problems.push(...hoverProbs);
        } catch {
          // Element moved or detached during hover; ignore.
        }
      }
    } finally {
      await page.evaluate(clearHoverProbeTargets);
      await page.mouse.move(0, 0).catch(() => {});
    }
  }

  return {
    problems,
    messages: problems.map(p => p.message),
  };
}

/**
 * Full zero-dependency CDP page audit (identical checks & desktop :hover probe as auditPlaywrightPage).
 */
export async function auditCdpPage(cdp, options = {}) {
  const { requireCover = false, probeHover = true } = options;
  await cdp.evaluate(preparePageForAudit);
  const problems = await cdp.evaluate(inPageAudit, { requireCover, stickyAllowSelector: options.stickyAllowSelector });

  const vp = cdp.viewportSize();
  if (probeHover && vp && vp.width >= 900) {
    const probeSelectors = await cdp.evaluate(markHoverProbeTargets);
    try {
      for (const sel of probeSelectors) {
        try {
          const hovered = await cdp.hoverSelector(sel);
          if (hovered) {
            const hoverProbs = await cdp.evaluate(inPageAudit, { hoverRootSelector: sel });
            problems.push(...hoverProbs);
          }
        } catch {}
      }
    } finally {
      await cdp.evaluate(clearHoverProbeTargets);
      await cdp.resetMouse();
    }
  }

  return {
    problems,
    messages: problems.map(p => p.message),
  };
}

/**
 * Normalizes a contrast message into a data-volume-invariant UI rule signature
 * (strips the quoted dynamic text sample at the end so 50 identical feed cards
 * count as 1 CSS rule signature rather than 50).
 */
export function contrastRuleSignature(message) {
  return message.replace(/:?\s+"[^"]*"$/, '');
}

/**
 * Evaluates collected route problems against a ratcheted baseline map.
 * - Routes not in `baseline.legacyContrastBudgets` are STRICT (0 issues in every category).
 * - Legacy routes still enforce 0 issues on overflow, clipping, obstruction, media, svg, and runtime,
 *   and enforce `uniqueContrastRules <= budget` so regressions are blocked regardless of list row volume.
 */
export function evaluateAgainstBaseline(entries, baseline = {}) {
  const budgets = baseline.legacyContrastBudgets || {};
  const hardFailures = [];
  const ratchetNotes = [];

  for (const { key, problems } of entries) {
    const budget = Object.hasOwn(budgets, key) ? budgets[key] : 0;
    const contrastIssues = problems.filter(p => p.category === 'contrast');
    const nonContrastIssues = problems.filter(p => p.category !== 'contrast');

    for (const p of nonContrastIssues) {
      hardFailures.push(`${key} [${p.category}]: ${p.message}`);
    }

    if (budget === 0) {
      for (const p of contrastIssues.slice(0, 12)) {
        hardFailures.push(`${key} [contrast ${contrastIssues.length} > budget 0]: ${p.message}`);
      }
      continue;
    }

    const byRule = new Map();
    for (const p of contrastIssues) {
      const sig = contrastRuleSignature(p.message);
      if (!byRule.has(sig)) byRule.set(sig, p);
    }
    const uniqueCount = byRule.size;

    if (uniqueCount > budget) {
      const extra = uniqueCount - budget;
      for (const p of [...byRule.values()].slice(0, Math.max(8, extra))) {
        hardFailures.push(`${key} [contrast rules ${uniqueCount} > budget ${budget}]: ${p.message}`);
      }
    } else if (uniqueCount < budget) {
      ratchetNotes.push(`${key}: legacy contrast rules dropped ${budget} -> ${uniqueCount} (can tighten baseline)`);
    }
  }

  return { hardFailures: [...new Set(hardFailures)], ratchetNotes };
}
