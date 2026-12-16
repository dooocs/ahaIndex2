import { categories, clock, pageSize, type Group } from '../lib/deal-board';

const storageKey = 'amazingindex.deals.saved.v1';
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const groups = Object.keys(categories) as Group[];

class DealBoard extends HTMLElement {
  private controller?: AbortController;
  private timer?: number;
  private toastTimer?: number;

  disconnectedCallback() {
    this.controller?.abort();
    clearInterval(this.timer);
    clearTimeout(this.toastTimer);
  }

  connectedCallback() {
    this.controller = new AbortController();
    const options = {signal: this.controller.signal};
    const el = <T extends HTMLElement = HTMLElement>(selector:string) => this.querySelector<T>(selector)!;
    const search = el<HTMLInputElement>('[type=search]');
    const only = el<HTMLInputElement>('[role=switch]');
    const [usage, period] = this.querySelectorAll('select');
    const dialog = el<HTMLDialogElement>('dialog');
    const table = el<HTMLTableElement>('table');
    const titles = table.tHead!.rows[0].cells;
    const sort = el('.sort');
    const empty = el('.empty');
    const toast = el('.toast');
    const tabs = Array.from(this.querySelectorAll<HTMLButtonElement>('[data-tab]'));
    const all = Array.from(table.tBodies, body => {
      const row = body.rows[0];
      const group = body.dataset.group as Group;
      const name = row.cells[0].title;
      const use = row.cells[1].title;
      const cycle = body.dataset.cycle!;
      const words = [categories[group][0], name, use, cycle, row.cells[2].title, row.cells[3].title,
        row.cells[4].title, row.cells[5].textContent].join(' ').toLowerCase();
      return { body, row, group, use, name, cycle, words, key:body.dataset.key!,
        checked:Date.parse(body.dataset.checked || ''), until:Number(body.dataset.until),
        save:row.querySelector<HTMLButtonElement>('button.save')!, more:row.querySelector('button.more')! };
    });
    type Entry = typeof all[number];
    let tab = this.dataset.initial as Group;
    let saved = new Set<string>();
    let page = 1, order = 0;
    let beforeSearch: Group | undefined;
    let open: Entry | undefined;
    let persistent = true;
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(data)) saved = new Set(data.filter(v=>typeof v === 'string'));
    } catch { persistent = false; }

    function expand(entry?: Entry) {
      if (open) {
        open.body.rows[1].hidden = true;
        open.row.classList.remove('open');
        open.more.setAttribute('aria-expanded','false');
        open.more.querySelector('span')!.textContent = '详情';
      }
      open = entry;
      if (!entry) return;
      entry.body.rows[1].hidden = false;
      entry.row.classList.add('open');
      entry.more.setAttribute('aria-expanded','true');
      entry.more.querySelector('span')!.textContent = '收起';
    }

    function reset() {
      page = 1;
      order = 0;
      usage.value = period.value = '';
      expand();
    }

    function choose(node: HTMLSelectElement, label: string, values: string[]) {
      const value = node.value;
      node.replaceChildren(new Option(label,''), ...Array.from(new Set(values), v => new Option(v,v)));
      node.value = values.includes(value) ? value : '';
      node.setAttribute('aria-label',label);
      node.parentElement!.querySelector('span')!.textContent = node.value || label;
      node.parentElement!.classList.toggle('on',!!node.value);
    }

    function render(followSearch = false) {
      const query = search.value.trim().toLowerCase();
      const words = query.split(/\s+/);
      const now = Date.now();
      const today = day.format(now);
      const current = all.filter(r=>r.until>now);
      const pool = current.filter(r => (!only.checked || (Number.isFinite(r.checked) && day.format(r.checked) === today))
        && words.every(w=>r.words.includes(w)));
      const inGroup = (group:Group) => pool.filter(r => group==='saved' ? saved.has(r.key) : r.group===group);
      if (followSearch && !inGroup(tab).length && pool.length) tab = groups.find(g=>inGroup(g).length)!;
      for (const button of tabs) {
        const g = button.dataset.tab as Group;
        button.setAttribute('aria-selected',String(tab===g));
        button.tabIndex = tab===g ? 0 : -1;
        button.querySelector('.num')!.textContent = String(inGroup(g).length);
        if (tab===g) {
          const area = button.parentElement!;
          if (button.offsetLeft < area.scrollLeft || button.offsetLeft + button.offsetWidth > area.scrollLeft + area.clientWidth)
            area.scrollLeft = button.offsetLeft - 10;
        }
      }
      const labels = categories[tab];
      el('[role=tabpanel]').setAttribute('aria-labelledby','tab-'+tab);
      table.setAttribute('aria-label',labels[0]+'对照表');
      titles[1].textContent = labels[1];
      titles[2].textContent = labels[2];
      titles[4].textContent = labels[3];
      titles[5].textContent = labels[4];
      titles[0].setAttribute('aria-sort',order===1 ? 'ascending' : order===-1 ? 'descending' : 'none');
      sort.classList.toggle('chosen',!!order);
      const list = inGroup(tab);
      const cycle = (r:Entry) => tab==='saved' ? categories[r.group][0] : r.cycle;
      choose(usage,'全部'+labels[1],list.map(r=>r.use));
      choose(period,labels[5],list.map(cycle));
      const rows = list.filter(r=>(!usage.value || r.use===usage.value) && (!period.value || cycle(r)===period.value));
      if (order) rows.sort((a,b)=>order*a.name.localeCompare(b.name,'zh-CN'));
      const total = Math.max(1,Math.ceil(rows.length/pageSize));
      page = Math.max(1,Math.min(page,total));
      const shown = rows.slice((page-1)*pageSize,page*pageSize);
      if (open && !shown.includes(open)) expand();
      const visible = new Set(shown);
      for (const r of all) r.body.hidden = !visible.has(r);
      for (const r of shown) {
        r.save.setAttribute('aria-pressed',String(saved.has(r.key)));
        r.save.title = saved.has(r.key) ? '取消收藏' : '收藏';
      }
      // Move the row and its details as a single unit only when order changes.
      const prior = Array.from(table.tBodies).filter(b=>!b.hidden);
      if (shown.some((r,i)=>r.body!==prior[i])) table.append(...shown.map(r=>r.body));
      el('.count').textContent = rows.length+' 项收录';
      el('[data-live]').textContent = labels[0]+'，'+rows.length+' 项';
      el('.notice').hidden = !(query || usage.value || period.value);
      el('.notice span').textContent = (query ? '所有分类共匹配 '+pool.length+' 项，' : '')+'当前显示 '+rows.length+' 项';
      table.hidden = !rows.length;
      empty.hidden = !!rows.length;
      const filtered = !!(query || usage.value || period.value || only.checked);
      const noSaved = tab==='saved' && !filtered;
      el('.empty h2').textContent = filtered ? '没有符合条件的服务' : noSaved ? '暂无有效收藏' : '本分类暂无有效福利';
      el('.empty p').textContent = filtered ? '试试其他关键词或放宽筛选条件。' : noSaved ? '点击服务右侧的书签即可收藏。' : '新条目核验通过后会在这里展示。';
      el('[data-brevo]').hidden = !query.includes('brevo');
      el('.empty button').textContent = filtered ? '清空筛选' : '浏览其他分类';
      el('.pages').hidden = total===1;
      el('.pages span').textContent = page+' / '+total;
      el<HTMLButtonElement>('[data-turn="-1"]').disabled = page<=1;
      el<HTMLButtonElement>('[data-turn="1"]').disabled = page>=total;
      const stamps = rows.map(r=>r.checked).filter(Number.isFinite);
      const last = stamps.length ? ' · 最近核验 '+clock.format(Math.max(...stamps)) : '';
      el('[data-summary]').textContent = tab==='saved' ? (persistent ? '收藏仅保存在当前浏览器' : '收藏仅本次访问有效')
        : tab==='deal'||tab==='edu' ? '领取条件以活动说明为准'+last
        : (tab==='host' ? '含网站与应用托管' : '免费资源每天核验一次') + last;
    }

    function select(g: Group) {
      reset();
      beforeSearch = undefined;
      tab = g;
      render();
    }
    tabs.forEach(b=>b.addEventListener('click',()=>select(b.dataset.tab as Group),options));
    el('.tabs').addEventListener('keydown', e => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault();
      const index = e.key==='Home' ? 0 : e.key==='End' ? groups.length-1 :
        (groups.indexOf(tab)+(e.key==='ArrowLeft' ? -1 : 1)+groups.length)%groups.length;
      select(groups[index]);
      tabs[index].focus({preventScroll:true});
    },options);
    search.addEventListener('input',()=>{
      if (search.value && !beforeSearch) beforeSearch = tab;
      if (!search.value && beforeSearch) { tab = beforeSearch; beforeSearch = undefined; }
      reset();
      render(true);
    },options);
    only.addEventListener('change',()=>{reset();render();},options);
    for (const node of [usage,period]) node.addEventListener('change',()=>{page=1;expand();render();},options);
    document.addEventListener('keydown', e => {
      if (e.key!=='/' || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))) return;
      e.preventDefault();
      search.focus();
    },options);
    this.addEventListener('click',e=>{
      if (!(e.target instanceof Element)) return;
      const button = e.target.closest('button');
      if (button?.matches('[data-guide]')) return dialog.showModal();
      if (button?.closest('dialog')) return dialog.close();
      if (button?.matches('[data-reset]')) {
        search.value = '';
        only.checked = false;
        beforeSearch = undefined;
        if (button.closest('.empty')) tab = groups.find(g=>all.some(r=>r.group===g && r.until>Date.now())) || 'api';
        reset();
        render(true);
        return;
      }
      if (button?.dataset.turn) {
        page += Number(button.dataset.turn);
        render();
        table.scrollIntoView({block:'start'});
        sort.focus({preventScroll:true});
        return;
      }
      if (button===sort) {
        order = order===1 ? -1 : order===-1 ? 0 : 1;
        page = 1;
        render();
        return;
      }
      const row = e.target.closest('.entry');
      if (!row) return;
      const entry = all.find(r=>r.row===row)!;
      if (button===entry.save) {
        const add = !saved.has(entry.key);
        if (add) saved.add(entry.key); else saved.delete(entry.key);
        try { localStorage.setItem(storageKey,JSON.stringify([...saved])); }
        catch { persistent = false; }
        render();
        if (entry.body.hidden) el('.tab[aria-selected=true]').focus({preventScroll:true});
        toast.textContent = (add ? '已加入我的收藏' : '已取消收藏') + (persistent ? '' : ' · 仅本次访问有效');
        toast.classList.add('is-on');
        clearTimeout(this.toastTimer);
        this.toastTimer = window.setTimeout(()=>toast.classList.remove('is-on'),1600);
      } else if (button || window.getSelection()?.isCollapsed) {
        expand(open===entry ? undefined : entry);
        if (open) open.body.scrollIntoView({block:'nearest'});
      }
    },options);

    function visitHash() {
      const target = all.find(r=>r.row.id===location.hash.slice(1) && r.until>Date.now());
      if (!target) return;
      search.value = '';
      only.checked = false;
      reset();
      tab = target.group;
      page = 1 + Math.floor(all.filter(r=>r.group===tab && r.until>Date.now()).indexOf(target)/pageSize);
      render();
      expand(target);
      target.body.scrollIntoView({block:'center'});
    }
    const refresh = () => render();
    window.addEventListener('hashchange',visitHash,options);
    window.addEventListener('pageshow',refresh,options);
    document.addEventListener('visibilitychange',refresh,options);
    this.timer = window.setInterval(refresh,60000);
    render(true);
    visitHash();
  }
}

if (!customElements.get('deal-board')) customElements.define('deal-board', DealBoard);
