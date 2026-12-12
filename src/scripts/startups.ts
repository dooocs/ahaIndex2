function setup() {
  const root = document.querySelector<HTMLElement>('[data-ventures]');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const form = get<HTMLFormElement>('form');
  const field = (name: string) => form.elements.namedItem(name) as HTMLSelectElement | HTMLInputElement;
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
  for (const n of names) field(n).value = query.get(n) || '';
  income.value = query.get('metric') || 'MRR';
  interval.value = query.get('days') || '';
  if (!income.value) income.value = 'MRR';
  let view = buttons.find(b => b.dataset.view === query.get('view'))?.dataset.view || 'discover';

  function update() {
    root!.dataset.mode = view;
    const ranking = view === 'income', growth = view === 'growth', byPeople = view === 'people';
    income.hidden = !ranking;
    interval.hidden = !growth;
    list.hidden = byPeople;
    directory.hidden = !byPeople;
    const values = Object.fromEntries(names.map(n => [n, field(n).value.trim()]));
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    const state = new URLSearchParams();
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
    const note = growth ? '只比较同一产品有具体金额的两个披露点。区间不同的记录不按增幅排名。'
      : ranking ? '按所选指标的最近一次收录金额排序，排除估算和下限。各案例的年份不同。'
      : byPeople ? '按人物查看相关产品，金额归属产品，不合计为个人收入。'
      : '收入按披露日期标注，均为历史记录。';
    get('[data-note]').textContent = values.topic === '一个人，一万元'
      ? '按独立开发、月营收或 MRR 至少 1,500 美元粗筛，仅作万元量级参考。' : note;
    document.querySelectorAll<HTMLElement>('[data-topic]').forEach(a => a.toggleAttribute('data-active', a.dataset.topic === values.topic));
    history.replaceState(history.state, '', location.pathname + (state.size ? '?' + state : ''));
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
    setTimeout(update, 0);
  });
  get('[data-clear]').addEventListener('click', () => form.reset());
  income.addEventListener('change', () => {
    if (income.value !== 'MRR') field('range').value = '';
    update();
  });
  interval.addEventListener('change', update);
  update();
}
setup();
document.addEventListener('astro:page-load', setup);
