import type { BriefingModalItem } from '../lib/briefing-modal';

function makeEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeDivider(symbol = ' · '): HTMLSpanElement {
  const sep = makeEl('span', undefined, symbol);
  sep.setAttribute('aria-hidden', 'true');
  return sep;
}

function initBriefingReveal() {
  const wraps = document.querySelectorAll<HTMLElement>('[data-briefing-more-wrap]');
  wraps.forEach((wrap) => {
    if (wrap.dataset.briefingBound === '1') return;
    wrap.dataset.briefingBound = '1';

    const button = wrap.querySelector<HTMLButtonElement>('[data-briefing-toggle]');
    const status = wrap.querySelector<HTMLElement>('[data-briefing-status]');
    const listId = button?.getAttribute('aria-controls');
    const list = listId ? document.getElementById(listId) : wrap.previousElementSibling;
    if (!button || !list) return;

    const extras = Array.from(list.querySelectorAll<HTMLElement>('[data-briefing-extra]'));
    const initialLimit = Number(wrap.dataset.initialLimit || 5);
    const totalCount = Number(wrap.dataset.totalCount || initialLimit + extras.length);
    const restCount = extras.length;
    if (restCount === 0) {
      wrap.hidden = true;
      return;
    }

    const sync = (expanded: boolean) => {
      extras.forEach((item) => {
        item.hidden = !expanded;
      });
      button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      button.textContent = expanded ? `收起其余 ${restCount} 条` : `查看更多（其余 ${restCount} 条）`;
      if (status) {
        status.textContent = expanded
          ? `已展示全部 ${totalCount} 条情报`
          : `当前展示 ${initialLimit} / ${totalCount} 条情报`;
      }
    };

    button.addEventListener('click', () => {
      const next = button.getAttribute('aria-expanded') !== 'true';
      sync(next);
    });
  });
}

function renderDigestSection(item: BriefingModalItem): HTMLElement {
  const sec = makeEl('section', 'briefing-section');
  const head = makeEl('div', 'briefing-section-head');
  head.appendChild(makeEl('div', 'briefing-section-label', item.digest.label));
  if (item.digest.byline) {
    head.appendChild(makeEl('div', 'briefing-section-byline', item.digest.byline));
  }
  sec.appendChild(head);

  if (item.digest.overviewParagraphs.length > 0) {
    const prose = makeEl('div', 'briefing-prose');
    for (const p of item.digest.overviewParagraphs) {
      prose.appendChild(makeEl('p', undefined, p));
    }
    sec.appendChild(prose);
  }

  if (item.digest.keyPoints.length > 0) {
    const ul = makeEl('ul', 'briefing-points');
    for (const pt of item.digest.keyPoints) {
      const li = makeEl('li');
      const bullet = makeEl('span', 'briefing-point-bullet', '▪');
      bullet.setAttribute('aria-hidden', 'true');
      li.appendChild(bullet);
      li.appendChild(makeEl('span', undefined, pt));
      ul.appendChild(li);
    }
    sec.appendChild(ul);
  }

  if (item.digest.tweets.length > 0) {
    const list = makeEl('div', 'briefing-tweet-list');
    for (const tw of item.digest.tweets) {
      const card = makeEl('div', 'briefing-tweet-card');
      const twHead = makeEl('div', 'briefing-tweet-head');
      twHead.appendChild(makeEl('span', undefined, `@${tw.author}`));
      if (tw.statsText) twHead.appendChild(makeEl('span', undefined, tw.statsText));
      card.appendChild(twHead);
      card.appendChild(makeEl('p', 'briefing-tweet-text', tw.text));
      list.appendChild(card);
    }
    sec.appendChild(list);
  }

  if (item.digest.rawPostDisclosure) {
    const details = makeEl('details', 'briefing-disclosure');
    details.appendChild(makeEl('summary', undefined, item.digest.rawPostDisclosure.summaryLabel));
    const body = makeEl('div', 'briefing-disclosure-body');
    const prose = makeEl('div', 'briefing-prose');
    for (const p of item.digest.rawPostDisclosure.paragraphs) {
      prose.appendChild(makeEl('p', undefined, p));
    }
    if (item.digest.rawPostDisclosure.paragraphs.length > 0) {
      body.appendChild(prose);
    }
    item.digest.rawPostDisclosure.subtles.forEach((subtleText, idx) => {
      const note = makeEl('div', 'briefing-subtle-note');
      note.appendChild(makeEl('div', 'briefing-subtle-note-label', `附言 ${idx + 1}`));
      note.appendChild(makeEl('p', 'briefing-raw-comment-text', subtleText));
      body.appendChild(note);
    });
    details.appendChild(body);
    sec.appendChild(details);
  }

  return sec;
}

function renderEditorialSection(editorial: NonNullable<BriefingModalItem['editorial']>): HTMLElement {
  const sec = makeEl('section', 'briefing-section');
  const head = makeEl('div', 'briefing-section-head');
  head.appendChild(makeEl('div', 'briefing-section-label', '编辑判断与生态对比'));
  if (editorial.ecosystem?.maturityLabel) {
    const badges = makeEl('div', 'briefing-section-badges');
    badges.appendChild(
      makeEl(
        'span',
        `briefing-tone-badge ${editorial.ecosystem.maturityTone}`,
        editorial.ecosystem.maturityLabel,
      ),
    );
    head.appendChild(badges);
  }
  sec.appendChild(head);

  if (editorial.insightParagraphs.length > 0) {
    const prose = makeEl('div', 'briefing-prose');
    for (const p of editorial.insightParagraphs) {
      prose.appendChild(makeEl('p', undefined, p));
    }
    sec.appendChild(prose);
  }

  if (editorial.ecosystem) {
    const eco = editorial.ecosystem;
    const hasEcoDetails = Boolean(
      eco.position || eco.uniqueValue || eco.competitors.length > 0,
    );
    if (hasEcoDetails) {
      const block = makeEl(
        'div',
        editorial.insightParagraphs.length > 0 ? 'briefing-eco-block' : 'briefing-eco-block is-only',
      );
      if (eco.position) {
        block.appendChild(makeEl('p', 'briefing-eco-line', `生态定位：${eco.position}`));
      }
      if (eco.uniqueValue) {
        block.appendChild(makeEl('p', 'briefing-eco-line', `差异化价值：${eco.uniqueValue}`));
      }
      if (eco.competitors.length > 0) {
        const compList = makeEl('div', 'briefing-competitor-list');
        for (const comp of eco.competitors) {
          const row = makeEl('div', 'briefing-competitor-item');
          row.appendChild(makeEl('span', 'briefing-competitor-name', comp.name));
          if (comp.starsText) {
            row.appendChild(makeEl('span', 'briefing-competitor-stars', comp.starsText));
          }
          if (comp.comparison) {
            row.appendChild(makeEl('span', undefined, comp.comparison));
          }
          compList.appendChild(row);
        }
        block.appendChild(compList);
      }
      sec.appendChild(block);
    }
  }

  return sec;
}

function renderCommunitySection(community: NonNullable<BriefingModalItem['community']>): HTMLElement {
  const sec = makeEl('section', 'briefing-section');
  const head = makeEl('div', 'briefing-section-head');
  head.appendChild(makeEl('div', 'briefing-section-label', '社区讨论与实测反馈'));

  if (community.sentimentLabel || community.countLabel) {
    const badges = makeEl('div', 'briefing-section-badges');
    if (community.sentimentLabel) {
      badges.appendChild(
        makeEl('span', `briefing-tone-badge ${community.sentimentTone}`, community.sentimentLabel),
      );
    }
    if (community.countLabel) {
      badges.appendChild(makeEl('span', 'briefing-section-byline', community.countLabel));
    }
    head.appendChild(badges);
  }
  sec.appendChild(head);

  if (community.coreDebate) {
    sec.appendChild(makeEl('p', 'briefing-debate-box', `核心争论：${community.coreDebate}`));
  }

  if (community.summaryParagraphs.length > 0) {
    const prose = makeEl('div', 'briefing-prose');
    for (const p of community.summaryParagraphs) {
      prose.appendChild(makeEl('p', undefined, p));
    }
    sec.appendChild(prose);
  }

  if (community.highlights.length > 0) {
    const list = makeEl('div', 'briefing-reply-list');
    for (const h of community.highlights) {
      const card = makeEl('div', 'briefing-reply-card');
      if (h.author) {
        card.appendChild(makeEl('span', 'briefing-reply-author', `@${h.author}`));
      }
      card.appendChild(makeEl('p', 'briefing-reply-point', h.point));
      list.appendChild(card);
    }
    sec.appendChild(list);
  }

  if (community.alternatives.length > 0) {
    const wrap = makeEl('div', 'briefing-alt-wrap');
    wrap.appendChild(makeEl('span', 'briefing-alt-label', '提及工具 / 替代方案：'));
    for (const alt of community.alternatives) {
      wrap.appendChild(makeEl('span', 'briefing-alt-pill', alt));
    }
    sec.appendChild(wrap);
  }

  if (community.rawComments.length > 0) {
    const buildCommentsNode = () => {
      const container = makeEl('div', 'briefing-disclosure-body');
      for (const c of community.rawComments) {
        const card = makeEl('div', 'briefing-raw-comment');
        const cHead = makeEl('div', 'briefing-raw-comment-head');
        cHead.appendChild(makeEl('span', undefined, `@${c.author}`));
        if (c.badge) cHead.appendChild(makeEl('span', undefined, c.badge));
        card.appendChild(cHead);
        card.appendChild(makeEl('p', 'briefing-raw-comment-text', c.text));
        container.appendChild(card);
      }
      return container;
    };

    if (community.highlights.length > 0 || community.summaryParagraphs.length > 0) {
      const details = makeEl('details', 'briefing-disclosure');
      details.appendChild(
        makeEl('summary', undefined, `查看 ${community.rawComments.length} 条精选原评论`),
      );
      details.appendChild(buildCommentsNode());
      sec.appendChild(details);
    } else {
      sec.appendChild(buildCommentsNode());
    }
  }

  return sec;
}

function renderNoveltySection(
  novelty: NonNullable<BriefingModalItem['novelty']>,
  isLeadSpotlight: boolean,
): HTMLElement {
  const sec = makeEl('section', 'briefing-section briefing-novelty-section');
  const head = makeEl('div', 'briefing-section-head');
  head.appendChild(
    makeEl(
      'div',
      'briefing-section-label',
      isLeadSpotlight && novelty.isDailyNewThing ? '今日新东西 · 新物种核验' : '新物种足迹核验',
    ),
  );

  const badges = makeEl('div', 'briefing-section-badges');
  badges.appendChild(makeEl('span', 'briefing-tone-badge experimental', novelty.kindLabel));
  const footprintParts = [novelty.footprintLabel, novelty.repoAgeLabel].filter(Boolean);
  if (footprintParts.length > 0) {
    badges.appendChild(makeEl('span', 'briefing-section-byline', footprintParts.join(' · ')));
  }
  head.appendChild(badges);
  sec.appendChild(head);

  const termBox = makeEl('p', 'briefing-debate-box');
  termBox.appendChild(makeEl('strong', 'briefing-novelty-term', `新词 / 标识：${novelty.term}`));
  const sep = makeEl('span', undefined, ' — ');
  sep.setAttribute('aria-hidden', 'true');
  termBox.appendChild(sep);
  termBox.appendChild(makeEl('span', undefined, novelty.oneLiner));
  sec.appendChild(termBox);

  if (novelty.whyNew) {
    const prose = makeEl('div', 'briefing-prose');
    prose.appendChild(makeEl('p', undefined, novelty.whyNew));
    sec.appendChild(prose);
  }

  const proofs = makeEl('div', 'briefing-alt-wrap');
  proofs.appendChild(makeEl('span', 'briefing-alt-label', '检索证据：'));
  proofs.appendChild(makeEl('span', 'briefing-alt-pill', `查询 ${novelty.searchQuery}`));
  proofs.appendChild(
    makeEl('span', 'briefing-alt-pill', `历史外部收录 ${novelty.priorExternalHits} 条`),
  );
  if (novelty.launchEchoHits > 0) {
    proofs.appendChild(
      makeEl('span', 'briefing-alt-pill', `同源首发共鸣 ${novelty.launchEchoHits} 条`),
    );
  }
  if (novelty.repoAgeLabel) {
    proofs.appendChild(makeEl('span', 'briefing-alt-pill', novelty.repoAgeLabel));
  }
  sec.appendChild(proofs);

  return sec;
}

function initBriefingModal() {
  const dialog = document.getElementById('briefing-detail-dialog') as HTMLDialogElement | null;
  const payloadEl = document.querySelector<HTMLScriptElement>('script[data-briefing-payload]');
  const listEl = document.getElementById('article-list');
  if (!dialog || !payloadEl || !listEl) return;
  if (dialog.dataset.modalBound === '1') return;
  dialog.dataset.modalBound = '1';

  let items: BriefingModalItem[] = [];
  try {
    const parsed = JSON.parse(payloadEl.textContent || '[]');
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    return;
  }
  if (items.length === 0) return;

  const kickerEl = dialog.querySelector<HTMLElement>('[data-briefing-kicker]');
  const bodyEl = dialog.querySelector<HTMLElement>('[data-briefing-body]');
  const titleEl = dialog.querySelector<HTMLElement>('[data-briefing-title]');
  const subtitleEl = dialog.querySelector<HTMLElement>('[data-briefing-subtitle]');
  const metaEl = dialog.querySelector<HTMLElement>('[data-briefing-meta]');
  const sectionsEl = dialog.querySelector<HTMLElement>('[data-briefing-sections]');
  const prevBtn = dialog.querySelector<HTMLButtonElement>('[data-briefing-prev]');
  const nextBtn = dialog.querySelector<HTMLButtonElement>('[data-briefing-next]');
  const posEl = dialog.querySelector<HTMLElement>('[data-briefing-pos]');
  const sourceLink = dialog.querySelector<HTMLAnchorElement>('[data-briefing-source]');
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-briefing-close]');

  if (
    !kickerEl ||
    !bodyEl ||
    !titleEl ||
    !subtitleEl ||
    !metaEl ||
    !sectionsEl ||
    !prevBtn ||
    !nextBtn ||
    !posEl ||
    !sourceLink
  ) {
    return;
  }

  let currentIndex = 0;
  const trackedModalOpens = new Set<string>();

  const renderAt = (index: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    currentIndex = clamped;
    const item = items[clamped];
    const isLeadSpotlight = clamped === 0 && Boolean(item.novelty?.isDailyNewThing);

    kickerEl.replaceChildren();
    kickerEl.appendChild(makeEl('span', 'briefing-dialog-rank', item.numLabel));
    if (isLeadSpotlight) {
      kickerEl.appendChild(makeEl('span', 'briefing-new-thing-badge', '今日新东西'));
    }
    if (item.dateLabel) {
      kickerEl.appendChild(makeDivider());
      kickerEl.appendChild(makeEl('span', undefined, item.dateLabel));
    }
    if (item.sourceName) {
      kickerEl.appendChild(makeDivider());
      kickerEl.appendChild(makeEl('span', undefined, item.sourceName));
    }

    titleEl.textContent = item.title;

    if (item.subtitle) {
      subtitleEl.textContent = item.subtitle;
      subtitleEl.hidden = false;
    } else {
      subtitleEl.textContent = '';
      subtitleEl.hidden = true;
    }

    metaEl.replaceChildren();
    metaEl.appendChild(makeEl('span', 'tag primary', item.category));
    for (const tag of item.tags) {
      metaEl.appendChild(makeEl('span', 'tag', tag));
    }
    metaEl.appendChild(makeEl('span', 'briefing-dialog-score', `推荐指数 ${item.ahaScore}`));
    for (const metric of item.metrics) {
      const mSpan = makeEl('span', 'article-metric');
      mSpan.appendChild(makeEl('span', 'metric-label', metric.label));
      mSpan.appendChild(makeEl('span', 'metric-value', metric.value));
      metaEl.appendChild(mSpan);
    }

    sectionsEl.replaceChildren();
    if (item.novelty) {
      sectionsEl.appendChild(renderNoveltySection(item.novelty, clamped === 0));
    }
    sectionsEl.appendChild(renderDigestSection(item));
    if (item.editorial) {
      sectionsEl.appendChild(renderEditorialSection(item.editorial));
    }
    if (item.community) {
      sectionsEl.appendChild(renderCommunitySection(item.community));
    }

    prevBtn.disabled = clamped === 0;
    nextBtn.disabled = clamped === items.length - 1;
    posEl.textContent = `${clamped + 1} / ${items.length}`;

    if (item.externalSource && /^https?:\/\//i.test(item.externalSource.url)) {
      sourceLink.href = item.externalSource.url;
      sourceLink.dataset.itemId = item.id;
      sourceLink.dataset.snapshotDate = item.snapshotDate;
      sourceLink.replaceChildren();
      sourceLink.appendChild(makeEl('span', undefined, item.externalSource.label));
      const arrow = makeEl('span', undefined, '↗');
      arrow.setAttribute('aria-hidden', 'true');
      sourceLink.appendChild(arrow);
      sourceLink.hidden = false;
    } else {
      sourceLink.removeAttribute('href');
      delete sourceLink.dataset.itemId;
      delete sourceLink.dataset.snapshotDate;
      sourceLink.replaceChildren();
      sourceLink.hidden = true;
    }

    bodyEl.scrollTop = 0;

    const trackKey = `${item.snapshotDate}:${item.id}`;
    if (item.id && item.snapshotDate && !trackedModalOpens.has(trackKey)) {
      trackedModalOpens.add(trackKey);
      document.dispatchEvent(
        new CustomEvent('aha:modal-opened', {
          detail: { item_id: item.id, snapshot_date: item.snapshotDate },
        }),
      );
    }
  };

  const openAt = (index: number) => {
    renderAt(index);
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
  };

  listEl.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const trigger = target.closest<HTMLElement>('[data-briefing-open]');
    if (trigger) {
      const idx = Number(trigger.dataset.briefingOpen);
      if (Number.isInteger(idx) && idx >= 0 && idx < items.length) {
        openAt(idx);
      }
      return;
    }

    if (target.closest('a, button, input, select, textarea, summary')) return;
    const selection = window.getSelection?.()?.toString().trim() ?? '';
    if (selection.length > 0) return;

    const card = target.closest<HTMLElement>('[data-briefing-card]');
    if (!card) return;
    const idx = Number(card.dataset.briefingCard);
    if (Number.isInteger(idx) && idx >= 0 && idx < items.length) {
      openAt(idx);
    }
  });

  prevBtn.addEventListener('click', () => {
    if (currentIndex > 0) renderAt(currentIndex - 1);
  });

  nextBtn.addEventListener('click', () => {
    if (currentIndex < items.length - 1) renderAt(currentIndex + 1);
  });

  closeBtn?.addEventListener('click', () => {
    dialog.close();
  });

  dialog.addEventListener('keydown', (event) => {
    if (!dialog.open || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' && currentIndex > 0) {
      event.preventDefault();
      renderAt(currentIndex - 1);
    } else if (event.key === 'ArrowRight' && currentIndex < items.length - 1) {
      event.preventDefault();
      renderAt(currentIndex + 1);
    }
  });

  // Feature-detected light-dismiss fallback for engines without `dialog[closedby="any"]`.
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    let backdropPointerDown = false;
    dialog.addEventListener('pointerdown', (event) => {
      if (event.target !== dialog) {
        backdropPointerDown = false;
        return;
      }
      const rect = dialog.getBoundingClientRect();
      backdropPointerDown =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
    });
    dialog.addEventListener('pointerup', (event) => {
      if (!backdropPointerDown || event.target !== dialog) {
        backdropPointerDown = false;
        return;
      }
      backdropPointerDown = false;
      const rect = dialog.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) dialog.close();
    });
  }
}

function initWeeklyBriefing() {
  initBriefingReveal();
  initBriefingModal();
}

initWeeklyBriefing();
document.addEventListener('astro:page-load', initWeeklyBriefing);
