function setup() {
  const root = document.querySelector<HTMLElement>('[data-ventures]');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const form = get<HTMLFormElement>('form');
  const field = (name: string) => form.elements.namedItem(name) as HTMLSelectElement | HTMLInputElement;
  const trigger = get<HTMLButtonElement>('[data-toggle-filters]');
  const badge = get('button[data-toggle-filters] b');
  const selected = get('.v-selected');
  const chips = get('[data-chips]');
  const clearSearch = get<HTMLButtonElement>('[data-clear-search]');
  clearSearch.addEventListener('click', () => {
    field('q').value = '';
    field('q').focus();
    update();
  });
  const help = get<HTMLDetailsElement>('.v-help');
  const expand = (open: boolean) => {
    trigger.setAttribute('aria-expanded', String(open));
    form.toggleAttribute('data-expanded', open);
  };
  trigger.addEventListener('click', () => expand(!form.hasAttribute('data-expanded')));
  const list = get<HTMLOListElement>('.v-list');
  const rows = [...list.querySelectorAll<HTMLElement>('[data-slug]')];
  // Include every co-founder and the full story even when only the summary is visible.
  const search = rows.map(r => [r.textContent, r.dataset.story, ...Array.from(r.querySelectorAll('.v-creator'), a => a.textContent)].join(' ').toLowerCase());
  const sort = get<HTMLSelectElement>('[data-sort]');
  const query = new URLSearchParams(location.search);
  // Bookmarks made before founders had dedicated pages.
  if (query.get('view') === 'people' && query.get('q')) {
    const match = [...list.querySelectorAll<HTMLAnchorElement>('.v-creator')].find(a => a.textContent === query.get('q'));
    if (match) {
      location.replace(match.href);
      return;
    }
  }
  const names = [...new FormData(form).keys()];
  for (const n of names) {
    const f = field(n);
    const v = query.get(n) || '';
    f.value = v;
    if (f instanceof HTMLSelectElement && f.selectedIndex === -1) {
      f.value = [...f.options].find(o => o.value.replaceAll(' ', '') === v)?.value || '';
    }
  }
  sort.value = query.get('sort') ?? (query.get('view') === 'income' ? query.get('metric') || 'MRR' : '');
  if (!sort.value) sort.value = '';
  if (sort.value && sort.value !== 'MRR') field('range').value = '';

  function updateFilters(values: Record<string,string>) {
    const active = names.filter(n => n !== 'q' && values[n]);
    badge.hidden = !active.length;
    badge.textContent = String(active.length);
    selected.hidden = !active.length;
    clearSearch.hidden = !values.q;
    chips.replaceChildren(...active.map(n => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.dataset.clearField = n;
      const label = (n === 'range' ? 'MRR ' : '') + values[n];
      chip.textContent = label;
      chip.setAttribute('aria-label', '移除筛选 ' + label);
      return chip;
    }));
  }
  chips.addEventListener('click', e => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-clear-field]');
    if (!chip) return;
    field(chip.dataset.clearField!).value = '';
    update();
    (chips.querySelector('button') ?? trigger).focus({preventScroll:true});
  });
  let previousSort = '';
  function update() {
    const metric = sort.value;
    list.toggleAttribute('data-ranked', !!metric);
    const values = Object.fromEntries(names.map(n => [n, field(n).value.trim()]));
    updateFilters(values);
    const state = new URLSearchParams();
    for (const name of ['utm_source', 'utm_medium']) {
      const value = query.get(name);
      if (value) state.set(name, value);
    }
    if (metric) state.set('sort', metric);
    for (const [n,v] of Object.entries(values)) if (v) state.set(n,v);
    const q = values.q.toLowerCase();
    const range = (field('range') as HTMLSelectElement).selectedIndex;
    const ordered = rows.filter((r,i) => {
      const d = r.dataset;
      const bucket = 1 + [100, 1000, 10000, 100000].filter(bound => Number(d.value) >= bound).length;
      const matches = search[i].includes(q) &&
        ['team','category','kind','model'].every(n => !values[n] || values[n] === d[n]) &&
        (!values.topic || d.topics!.split('|').includes(values.topic)) &&
        (range < 1 || (d.metric === 'MRR' && range === bucket)) &&
        (!metric || (d.rankable === 'yes' && metric === d.metric));
      r.hidden = !matches;
      return matches;
    });
    if (metric) ordered.sort((a,b) => Number(b.dataset.value) - Number(a.dataset.value));
    if (metric) list.append(...ordered);
    else if (previousSort) list.append(...rows);
    previousSort = metric;
    get('[data-count]').textContent = ordered.length + ' 个产品';
    get('.v-none').hidden = ordered.length > 0;
    const note = metric ? '按各产品最近披露的 ' + metric + ' 排序，仅比较明确金额。披露时间因产品而异。' : '';
    const explanation = get('[data-note]');
    explanation.textContent = [note, values.topic === '一个人，一万元'
      ? '此专题收录月营收或 MRR 至少 1,500 美元的独立开发产品，仅作万元量级参考。' : ''].filter(Boolean).join(' ');
    explanation.hidden = !explanation.textContent;
    document.querySelectorAll<HTMLElement>('[data-topic]').forEach(a => a.toggleAttribute('data-active', a.dataset.topic === values.topic));
    const url = location.pathname + (state.size ? '?' + state : '');
    if (location.pathname + location.search !== url) history.replaceState(history.state, '', url);
  }
  document.querySelectorAll<HTMLAnchorElement>('[data-topic]').forEach(a => a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const topic = field('topic');
    topic.value = topic.value === a.dataset.topic ? '' : a.dataset.topic!;
    update();
    root.scrollIntoView({ block: 'start' });
  }));
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => {
    if (e.target === field('range') && field('range').value && sort.value) sort.value = 'MRR';
    update();
  });
  form.addEventListener('reset', () => {
    sort.value = '';
    expand(false);
    setTimeout(update, 0);
  });
  get('[data-clear]').addEventListener('click', () => form.reset());
  sort.addEventListener('change', () => {
    if (sort.value && sort.value !== 'MRR') field('range').value = '';
    update();
  });
  const controller = new AbortController();
  document.addEventListener('astro:before-swap', () => controller.abort(), {once:true});
  document.addEventListener('click', e => {
    if (!help.contains(e.target as Node)) help.open = false;
  }, {signal:controller.signal});
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') {
      if (help.open) {
        help.open = false;
        help.querySelector('summary')?.focus();
      } else if (form.hasAttribute('data-expanded') && e.target !== field('q')) {
        expand(false);
        trigger.focus();
      }
    } else if (e.key === '/' && !(e.target as HTMLElement).closest('input, select, textarea, [contenteditable]')) {
      e.preventDefault();
      field('q').focus();
    }
  }, {signal:controller.signal});
  update();
}
setup();
document.addEventListener('astro:page-load', setup);
