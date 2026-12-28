// Zero-Tiptap bookmark card renderer and interactive directory enhancement,
// shared between the static blog reader (blog-reader.ts) and the editor preview (blog-bookmark.ts).
import {
  bookmarkHost,
  normalizeBookmarkTags,
  normalizeBookmarkUrl,
  type BlogBookmarkAttrs,
} from '../lib/blog-content.ts';

function splitTags(raw: string): string[] {
  return raw.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
}

export function readBookmarkAttrsFromDataset(element: HTMLElement): BlogBookmarkAttrs | null {
  const url = normalizeBookmarkUrl(element.dataset.url || '');
  if (!url) return null;
  const status = element.dataset.status === 'archived' ? 'archived' : 'active';
  return {
    url,
    title: (element.dataset.title || '').trim() || bookmarkHost(url),
    description: (element.dataset.description || '').trim(),
    tip: (element.dataset.tip || '').trim(),
    tags: normalizeBookmarkTags(element.dataset.tags || ''),
    addedAt: (element.dataset.addedAt || '').trim(),
    status,
    ...(element.dataset.sponsored === 'true' ? { sponsored: true } : {}),
  };
}

function attachFavicon(badge: HTMLElement, url: string): void {
  if (badge.dataset.faviconLoaded) return;
  badge.dataset.faviconLoaded = 'true';
  try {
    const parsed = new URL(url);
    const img = document.createElement('img');
    img.className = 'bookmark-favicon';
    img.alt = '';
    img.width = 20;
    img.height = 20;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0 && badge.isConnected) {
        badge.textContent = '';
        badge.classList.add('has-icon');
        badge.append(img);
      }
    }, { once: true });
    img.addEventListener('error', () => {
      img.remove();
    }, { once: true });
    img.src = `${parsed.origin}/favicon.ico`;
  } catch {
    // Keep monogram fallback.
  }
}

export function createMonogramBadge(host: string, url: string): HTMLElement {
  const badge = document.createElement('span');
  badge.className = 'bookmark-badge';
  badge.setAttribute('aria-hidden', 'true');
  const initial = (host.replace(/[^a-z0-9\u4e00-\u9fa5]/gi, '')[0] || 'W').toUpperCase();
  badge.textContent = initial;
  attachFavicon(badge, url);
  return badge;
}

export function buildBookmarkCardBody(
  attrs: BlogBookmarkAttrs,
  options: { interactive: boolean; latestEdition?: string; onTagClick?: (tag: string) => void },
): HTMLElement {
  const host = bookmarkHost(attrs.url);
  const archived = attrs.status === 'archived';
  const tags = splitTags(attrs.tags);
  const isLatest = Boolean(
    options.latestEdition && attrs.addedAt && attrs.addedAt === options.latestEdition && !archived,
  );

  const card = document.createElement('div');
  card.className = 'bookmark-card-inner';
  if (archived) card.classList.add('is-archived');

  const head = document.createElement('div');
  head.className = 'bookmark-card-head';

  const identity = document.createElement('div');
  identity.className = 'bookmark-identity';
  identity.append(createMonogramBadge(host, attrs.url));

  const titleWrap = document.createElement('div');
  titleWrap.className = 'bookmark-title-wrap';

  if (options.interactive) {
    const link = document.createElement('a');
    link.className = 'bookmark-link';
    link.href = attrs.url;
    link.target = '_blank';
    link.rel = attrs.sponsored ? 'noopener sponsored' : 'noopener noreferrer';
    link.textContent = attrs.title || host;
    const arrow = document.createElement('span');
    arrow.className = 'bookmark-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    link.append(arrow);
    titleWrap.append(link);
  } else {
    const heading = document.createElement('strong');
    heading.className = 'bookmark-link';
    heading.textContent = attrs.title || host;
    titleWrap.append(heading);
  }

  const hostLine = document.createElement('span');
  hostLine.className = 'bookmark-host';
  hostLine.textContent = host;
  titleWrap.append(hostLine);

  identity.append(titleWrap);
  head.append(identity);

  const meta = document.createElement('div');
  meta.className = 'bookmark-meta';
  if (archived) {
    const badge = document.createElement('span');
    badge.className = 'bookmark-pill is-archived';
    badge.textContent = '已失效';
    meta.append(badge);
  }
  if (attrs.addedAt) {
    const edition = document.createElement('span');
    edition.className = 'bookmark-pill' + (isLatest ? ' is-new' : '');
    edition.textContent = isLatest ? `新 · ${attrs.addedAt}` : attrs.addedAt;
    meta.append(edition);
  }
  if (meta.childElementCount) head.append(meta);
  card.append(head);

  if (attrs.description) {
    const desc = document.createElement('p');
    desc.className = 'bookmark-desc';
    desc.textContent = attrs.description;
    card.append(desc);
  }

  if (attrs.tip) {
    const tip = document.createElement('p');
    tip.className = 'bookmark-tip';
    const label = document.createElement('span');
    label.className = 'bookmark-tip-label';
    label.textContent = '怎么玩';
    const body = document.createElement('span');
    body.textContent = attrs.tip;
    tip.append(label, body);
    card.append(tip);
  }

  if (tags.length) {
    const tagRow = document.createElement('div');
    tagRow.className = 'bookmark-tags';
    for (const tag of tags) {
      if (options.interactive && options.onTagClick) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bookmark-tag';
        btn.textContent = tag;
        btn.addEventListener('click', () => options.onTagClick?.(tag));
        tagRow.append(btn);
      } else {
        const chip = document.createElement('span');
        chip.className = 'bookmark-tag';
        chip.textContent = tag;
        tagRow.append(chip);
      }
    }
    card.append(tagRow);
  }

  return card;
}

export function hydrateBookmarks(root: ParentNode): void {
  const rawNodes = Array.from(root.querySelectorAll<HTMLElement>('[data-blog-bookmark="true"]'));
  if (!rawNodes.length) return;

  type CardRecord = {
    element: HTMLElement;
    attrs: BlogBookmarkAttrs;
    tags: string[];
    searchText: string;
    sectionHeading: HTMLElement | null;
  };

  const editionCounts = new Map<string, number>();
  const validEntries: { element: HTMLElement; attrs: BlogBookmarkAttrs }[] = [];

  for (const el of rawNodes) {
    const attrs = readBookmarkAttrsFromDataset(el);
    if (!attrs) {
      el.remove();
      continue;
    }
    if (attrs.addedAt && attrs.status === 'active') {
      editionCounts.set(attrs.addedAt, (editionCounts.get(attrs.addedAt) ?? 0) + 1);
    }
    validEntries.push({ element: el, attrs });
  }
  if (!validEntries.length) return;

  const editions = [...editionCounts.keys()].sort((a, b) => b.localeCompare(a, 'en'));
  const latestEdition = editions.length >= 2 ? editions[0] : undefined;

  let activeTag = '';
  let activeEdition = '';
  let activeQuery = '';
  let applyFilter: () => void = () => {};

  const cards: CardRecord[] = [];
  const enableTagFilter = validEntries.length >= 3;

  for (const { element, attrs } of validEntries) {
    const tags = splitTags(attrs.tags);
    const hasStaticBody = Boolean(element.querySelector('.bookmark-card-inner'));

    if (hasStaticBody) {
      const badge = element.querySelector<HTMLElement>('.bookmark-badge');
      if (badge) attachFavicon(badge, attrs.url);
      if (enableTagFilter) {
        const tagRow = element.querySelector('.bookmark-tags');
        if (tagRow) {
          for (const chip of Array.from(tagRow.querySelectorAll('span.bookmark-tag'))) {
            const tag = chip.textContent?.trim() || '';
            if (!tag) continue;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'bookmark-tag';
            btn.textContent = tag;
            btn.addEventListener('click', () => {
              activeTag = activeTag === tag ? '' : tag;
              applyFilter();
            });
            chip.replaceWith(btn);
          }
        }
      }
    } else {
      const body = buildBookmarkCardBody(attrs, {
        interactive: true,
        latestEdition,
        onTagClick: enableTagFilter ? (tag) => {
          activeTag = activeTag === tag ? '' : tag;
          applyFilter();
        } : undefined,
      });
      element.className = 'blog-bookmark-card';
      if (attrs.status === 'archived') element.classList.add('is-archived');
      element.replaceChildren(body);
    }

    let sectionHeading: HTMLElement | null = null;
    let cursor = element.previousElementSibling;
    while (cursor) {
      if (cursor.tagName === 'H2') {
        sectionHeading = cursor as HTMLElement;
        break;
      }
      cursor = cursor.previousElementSibling;
    }

    cards.push({
      element,
      attrs,
      tags,
      searchText: `${attrs.title} ${bookmarkHost(attrs.url)} ${attrs.description} ${attrs.tip} ${attrs.tags}`.toLowerCase(),
      sectionHeading,
    });
  }

  if (cards.length < 3) return;

  const articleBody = cards[0].element.closest('.article-body');
  if (!articleBody || articleBody.querySelector('.bookmark-directory-bar')) return;

  const activeCount = cards.filter((item) => item.attrs.status === 'active').length;
  const archivedCount = cards.length - activeCount;
  const tagCounts = new Map<string, number>();
  for (const card of cards) {
    for (const tag of card.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const sortedTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, 14)
    .map(([tag]) => tag);

  const bar = document.createElement('section');
  bar.className = 'bookmark-directory-bar';
  bar.setAttribute('aria-label', '网站清单筛选');

  const topRow = document.createElement('div');
  topRow.className = 'bookmark-bar-top';

  const stats = document.createElement('div');
  stats.className = 'bookmark-bar-stats';
  stats.textContent = archivedCount
    ? `共收录 ${activeCount} 个网站 · ${archivedCount} 个已失效`
    : `共收录 ${activeCount} 个网站`;

  const actions = document.createElement('div');
  actions.className = 'bookmark-bar-actions';

  const randomBtn = document.createElement('button');
  randomBtn.type = 'button';
  randomBtn.className = 'button quiet bookmark-random-btn';
  randomBtn.textContent = '随机逛一个';
  actions.append(randomBtn);

  topRow.append(stats, actions);
  bar.append(topRow);

  const controls = document.createElement('div');
  controls.className = 'bookmark-bar-controls';

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'bookmark-search-input';
  searchInput.placeholder = '搜索网站名、域名或玩法…';
  searchInput.setAttribute('aria-label', '搜索本文收录的网站');
  controls.append(searchInput);

  let editionSelect: HTMLSelectElement | null = null;
  if (editions.length >= 2) {
    editionSelect = document.createElement('select');
    editionSelect.className = 'bookmark-edition-select';
    editionSelect.setAttribute('aria-label', '按收录期数筛选');
    editionSelect.add(new Option(`全部期数（${cards.length}）`, ''));
    for (const edition of editions) {
      const count = cards.filter((item) => item.attrs.addedAt === edition).length;
      const suffix = edition === latestEdition ? ' · 最新' : '';
      editionSelect.add(new Option(`${edition}${suffix}（${count}）`, edition));
    }
    controls.append(editionSelect);
  }
  bar.append(controls);

  const tagButtons: HTMLButtonElement[] = [];
  if (sortedTags.length) {
    const tagRow = document.createElement('div');
    tagRow.className = 'bookmark-filter-tags';
    tagRow.setAttribute('role', 'group');
    tagRow.setAttribute('aria-label', '按网站标签筛选');

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'bookmark-filter-chip';
    allBtn.dataset.tag = '';
    allBtn.textContent = '全部';
    allBtn.setAttribute('aria-pressed', 'true');
    tagButtons.push(allBtn);
    tagRow.append(allBtn);

    for (const tag of sortedTags) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bookmark-filter-chip';
      btn.dataset.tag = tag;
      btn.textContent = `${tag} ${tagCounts.get(tag)}`;
      btn.setAttribute('aria-pressed', 'false');
      tagButtons.push(btn);
      tagRow.append(btn);
    }
    bar.append(tagRow);
  }

  const feedback = document.createElement('div');
  feedback.className = 'bookmark-bar-feedback';
  feedback.hidden = true;
  const feedbackText = document.createElement('span');
  feedbackText.className = 'bookmark-feedback-text';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'text-link';
  resetBtn.textContent = '重置筛选';
  feedback.append(feedbackText, resetBtn);
  bar.append(feedback);

  const spotlightNote = document.createElement('div');
  spotlightNote.className = 'bookmark-spotlight-note';
  spotlightNote.hidden = true;
  bar.append(spotlightNote);

  const emptyNotice = document.createElement('p');
  emptyNotice.className = 'empty-state bookmark-empty-state';
  emptyNotice.textContent = '当前筛选条件下没有匹配的网站。';
  emptyNotice.hidden = true;

  const firstBookmark = cards[0].element;
  const anchorNode = cards[0].sectionHeading && cards[0].sectionHeading.parentElement === articleBody
    ? cards[0].sectionHeading
    : firstBookmark;
  articleBody.insertBefore(bar, anchorNode);
  articleBody.append(emptyNotice);

  const managedSections = new Set<HTMLElement>(
    cards.map((card) => card.sectionHeading).filter((el): el is HTMLElement => Boolean(el)),
  );
  let lastSpotlight: HTMLElement | null = null;
  let spotlightTimer: number | undefined;

  applyFilter = () => {
    const query = activeQuery.trim().toLowerCase();
    const isFiltering = Boolean(query || activeTag || activeEdition);
    let visibleCount = 0;
    const sectionHits = new Map<HTMLElement, number>();

    for (const card of cards) {
      const matchQuery = !query || card.searchText.includes(query);
      const matchTag = !activeTag || card.tags.includes(activeTag);
      const matchEdition = !activeEdition || card.attrs.addedAt === activeEdition;
      const visible = matchQuery && matchTag && matchEdition;
      card.element.hidden = !visible;
      if (visible) {
        visibleCount++;
        if (card.sectionHeading) {
          sectionHits.set(card.sectionHeading, (sectionHits.get(card.sectionHeading) ?? 0) + 1);
        }
      }
    }

    for (const section of managedSections) {
      section.hidden = isFiltering && !sectionHits.get(section);
    }

    for (const btn of tagButtons) {
      btn.setAttribute('aria-pressed', String((btn.dataset.tag || '') === activeTag));
    }
    if (editionSelect) editionSelect.value = activeEdition;

    feedback.hidden = !isFiltering;
    if (isFiltering) {
      feedbackText.textContent = `已筛选出 ${visibleCount} / ${cards.length} 个网站`;
    }
    emptyNotice.hidden = !isFiltering || visibleCount > 0;
  };

  searchInput.addEventListener('input', () => {
    activeQuery = searchInput.value;
    applyFilter();
  });
  editionSelect?.addEventListener('change', () => {
    activeEdition = editionSelect?.value ?? '';
    applyFilter();
  });
  for (const btn of tagButtons) {
    btn.addEventListener('click', () => {
      activeTag = btn.dataset.tag || '';
      applyFilter();
    });
  }
  resetBtn.addEventListener('click', () => {
    activeTag = '';
    activeEdition = '';
    activeQuery = '';
    searchInput.value = '';
    if (editionSelect) editionSelect.value = '';
    applyFilter();
  });

  randomBtn.addEventListener('click', () => {
    const pool = cards.filter((card) => !card.element.hidden && card.attrs.status === 'active');
    if (!pool.length) {
      spotlightNote.hidden = false;
      spotlightNote.textContent = '当前筛选结果里没有可随机打开的正常网站。';
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (lastSpotlight) lastSpotlight.classList.remove('is-spotlight');
    clearTimeout(spotlightTimer);
    pick.element.classList.add('is-spotlight');
    lastSpotlight = pick.element;
    pick.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    spotlightTimer = window.setTimeout(() => {
      pick.element.classList.remove('is-spotlight');
    }, 3200);

    const label = document.createElement('span');
    label.textContent = '手气不错：';
    const go = document.createElement('a');
    go.href = pick.attrs.url;
    go.target = '_blank';
    go.rel = 'noopener noreferrer';
    go.className = 'text-link';
    go.textContent = `${pick.attrs.title} ↗`;
    spotlightNote.replaceChildren(label, go);
    spotlightNote.hidden = false;
  });
}
