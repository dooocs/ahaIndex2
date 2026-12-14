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
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-view]')];
  const list = get<HTMLOListElement>('.v-list');
  const rows = [...list.querySelectorAll<HTMLElement>('[data-slug]')];
  const directory = get<HTMLElement>('.v-people');
  const people = [...directory.querySelectorAll<HTMLElement>('[data-person]')];
  const authors = new Map<string, string[]>();
  for (const person of people) {
    person.querySelectorAll<HTMLElement>('[data-work]').forEach(a => {
      const key = a.dataset.work!;
      authors.set(key, [...(authors.get(key) ?? []), person.dataset.person!]);
    });
  }
  const search = rows.map(r => (r.textContent + ' ' + authors.get(r.dataset.slug!)?.join(' ')).toLowerCase());
  const income = get<HTMLSelectElement>('[data-income]');
  const interval = get<HTMLSelectElement>('[data-window]');
  const query = new URLSearchParams(location.search);
  const names = [...new FormData(form).keys()];
  for (const n of names) {
    const f = field(n);
    const v = query.get(n) || '';
    f.value = v;
    if (f instanceof HTMLSelectElement && f.selectedIndex === -1) {
      f.value = [...f.options].find(o => o.value.replaceAll(' ', '') === v)?.value || '';
    }
  }
  income.value = query.get('metric') || 'MRR';
  interval.value = query.get('days') || '';
  if (!income.value) income.value = 'MRR';
  if (income.value !== 'MRR' && query.get('view') === 'income') field('range').value = '';
  let view = buttons.find(b => b.dataset.view === query.get('view'))?.dataset.view || 'discover';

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
  function update() {
    root!.dataset.mode = view;
    const ranking = view === 'income', growth = view === 'growth', byPeople = view === 'people';
    income.parentElement!.hidden = !ranking;
    interval.parentElement!.hidden = !growth;
    list.hidden = byPeople;
    directory.hidden = !byPeople;
    const values = Object.fromEntries(names.map(n => [n, field(n).value.trim()]));
    updateFilters(values);
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    const state = new URLSearchParams();
    for (const name of ['utm_source', 'utm_medium']) {
      const value = query.get(name);
      if (value) state.set(name, value);
    }
    if (view !== 'discover') state.set('view', view);
    if (ranking) state.set('metric', income.value);
    if (growth && interval.value) state.set('days', interval.value);
    for (const [n,v] of Object.entries(values)) if (v) state.set(n,v);
    const q = values.q.toLowerCase();
    const range = (field('range') as HTMLSelectElement).selectedIndex;
    const ids = new Set<string>();
    const ordered = rows.filter((r,i) => {
      const d = r.dataset;
      const bucket = 1 + [100, 1000, 10000, 100000].filter(bound => Number(d.value) >= bound).length;
      const matches = search[i].includes(q) &&
        ['team','category','kind','model'].every(n => !values[n] || values[n] === d[n]) &&
        (!values.topic || d.topics!.split('|').includes(values.topic)) &&
        (range < 1 || (d.metric === 'MRR' && range === bucket)) &&
        (!ranking || (d.rankable === 'yes' && income.value === d.metric)) &&
        (!growth || (d.percent != null && (!interval.value || d.days === interval.value)));
      r.hidden = !matches;
      if (matches) ids.add(d.slug!);
      return matches;
    });
    if (ranking) ordered.sort((a,b) => Number(b.dataset.value) - Number(a.dataset.value));
    if (growth && interval.value) ordered.sort((a,b) => Number(b.dataset.percent) - Number(a.dataset.percent));
    if (!byPeople) for (const r of ordered) list.append(r);
    let count = ids.size;
    if (byPeople) {
      count = 0;
      const authorSearch = q && people.some(p => p.dataset.person!.toLowerCase().includes(q));
      for (const p of people) {
        let hasWork = false;
        for (const a of p.querySelectorAll<HTMLElement>('[data-work]')) {
          a.hidden = !ids.has(a.dataset.work!);
          if (!a.hidden) hasWork = true;
        }
        p.hidden = !hasWork || !!(authorSearch && !p.dataset.person!.toLowerCase().includes(q));
        if (!p.hidden) count++;
      }
    }
    get('[data-count]').textContent = count + (byPeople ? ' 位创业者' : ' 个产品');
    get('.v-none').hidden = count > 0;
    const note = growth ? '只比较同一产品的两次明确披露。选择相同周期后，按增幅排序。'
      : ranking ? '按所选指标的最新披露额排序，排除估算和下限。各产品披露时间不同。'
      : byPeople ? '收入归属各自的产品，不合计为个人所得。' : '';
    const explanation = get('[data-note]');
    explanation.textContent = [note, values.topic === '一个人，一万元'
      ? '此专题收录月营收或 MRR 至少 1,500 美元的独立开发产品，仅作万元量级参考。' : ''].filter(Boolean).join(' ');
    explanation.hidden = !explanation.textContent;
    document.querySelectorAll<HTMLElement>('[data-topic]').forEach(a => a.toggleAttribute('data-active', a.dataset.topic === values.topic));
    const url = location.pathname + (state.size ? '?' + state : '');
    if (location.pathname + location.search !== url) history.replaceState(history.state, '', url);
  }
  buttons.forEach(b => b.addEventListener('click', () => {
    view = b.dataset.view!;
    if (view === 'income' && field('range').value) income.value = 'MRR';
    update();
  }));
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
    if (e.target === field('range') && field('range').value) income.value = 'MRR';
    update();
  });
  form.addEventListener('reset', () => {
    interval.value = '';
    income.value = 'MRR';
    expand(false);
    setTimeout(update, 0);
  });
  get('[data-clear]').addEventListener('click', () => form.reset());
  income.addEventListener('change', () => {
    if (income.value !== 'MRR') field('range').value = '';
    update();
  });
  interval.addEventListener('change', update);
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
