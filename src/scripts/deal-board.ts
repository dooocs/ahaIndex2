import { sourceName, toCsv, type Mark, type Candidate } from '../lib/deal-candidates';
import {
  brevoLimit, candidateMarket, capacityLabels, capacityRank, categories,
  classifyCandidateDemand, clock, defaultMarket, domainGuidance,
  domainSubDimensions, isBuilderCandidate, markets, pageSize,
  subDimensionEmptyAdvice, subDimensionRank, subPreviewSize,
  type CapacityLevel, type Group, type Market, type SubDimension,
} from '../lib/deal-board';

const markKey = 'amazingindex.deals.my-checks.v1';
const expandStep = 20;
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const groups = Object.keys(categories) as Group[];
const marketKeys = Object.keys(markets) as Market[];
const legacyGroupMap: Record<string, Group> = {
  api: 'ai',
  host: 'compute',
  saas: 'ops',
  edu: 'ops',
  deal: 'ops',
};

function resolveGroup(raw: string | undefined): Group {
  if (raw && Object.hasOwn(categories, raw)) return raw as Group;
  if (raw && Object.hasOwn(legacyGroupMap, raw)) return legacyGroupMap[raw];
  return 'ai';
}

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
    const options = { signal: this.controller.signal };
    const el = <T extends HTMLElement = HTMLElement>(selector: string) => this.querySelector<T>(selector)!;
    const search = el<HTMLInputElement>('[type=search]');
    const only = el<HTMLInputElement>('[role=switch]');
    const subSelect = el<HTMLSelectElement>('select[data-sub]');
    const levelSelect = el<HTMLSelectElement>('select[data-level]');
    const status = el<HTMLSelectElement>('[data-status]');
    const exportBtn = el<HTMLButtonElement>('[data-export]');
    const switchMarketBtn = el<HTMLButtonElement>('[data-switch-market]');
    const dialog = el<HTMLDialogElement>('dialog');
    const table = el<HTMLTableElement>('table.board-table');
    const titles = table.tHead!.rows[0].cells;
    const sort = el('.sort');
    const empty = el('.empty');
    const toast = el('.toast');
    const tabs = Array.from(this.querySelectorAll<HTMLButtonElement>('button[data-tab]'));
    const marketBtns = Array.from(this.querySelectorAll<HTMLButtonElement>('button[data-market]'));
    table.querySelectorAll('tbody[data-pending], tbody.sub-fold').forEach(b => b.remove());

    const all = Array.from(table.tBodies, body => {
      const row = body.rows[0];
      const group = resolveGroup(body.dataset.group);
      const itemMarket = (body.dataset.scope as Market) || defaultMarket;
      const sub = (body.dataset.sub || row.cells[0].title) as SubDimension;
      const name = row.cells[1].title;
      const levelCode = ((body.dataset.levelCode as CapacityLevel) || 'L1');
      const levelLabel = body.dataset.level || capacityLabels[levelCode];
      const words = [
        markets[itemMarket], categories[group][0], categories[group][1], sub, name,
        levelLabel, row.cells[2].title, row.cells[3].title, row.cells[4].title, row.cells[5].textContent,
      ].join(' ').toLowerCase();
      return {
        candidate: undefined as Candidate | undefined,
        body, row, group, market: itemMarket, sub, name, levelCode, levelLabel, words,
        key: body.dataset.key!,
        checked: Date.parse(body.dataset.checked || ''),
        until: Number(body.dataset.until),
        more: row.querySelector<HTMLButtonElement>('button.more')!,
      };
    });
    type Entry = typeof all[number];

    // Retain the names and sources of checked records even after a listing expires.
    const marks = new Map<string, { mark: Mark; fields: string[] }>();
    const rawCandidates: (Candidate & { market?: Market })[] = JSON.parse(el('[data-candidates]').textContent || '[]');
    const candidates = rawCandidates.filter(isBuilderCandidate);
    const template = el<HTMLTemplateElement>('[data-candidate]');

    // Only create rows on the page being viewed. All labels are plain text.
    function createItem(c: Candidate & { market?: Market }): Entry {
      const key = 'lead-' + c.id;
      const itemMarket = candidateMarket(c);
      const { group, sub } = classifyCandidateDemand(c);
      const levelCode: CapacityLevel = 'pending';
      const levelLabel = capacityLabels.pending;
      const limit = /^Brevo\b/i.test(c.name) ? brevoLimit : c.check;
      const need = c.group === 'edu' ? '学生身份待确认' : itemMarket === 'cn' ? '大陆资格待确认' : '海外条款待核对';
      const plankText = limit + ' · ' + need;
      let node: HTMLTableSectionElement | undefined;
      function mount() {
        if (node) return node;
        const block = template.content.querySelector('tbody')!.cloneNode(true) as HTMLTableSectionElement;
        const pick = (q: string) => block.querySelector<HTMLElement>(q)!;
        block.dataset.key = key;
        block.dataset.group = group;
        block.dataset.sub = sub;
        block.dataset.level = levelLabel;
        block.dataset.levelCode = levelCode;
        block.dataset.scope = itemMarket;
        block.dataset.until = String(c.until);
        const row = block.rows[0];
        row.id = key;
        block.rows[1].id = 'detail-' + key;
        const sourceText = c.source === 'index' ? '目录线索' : sourceName(c);
        const cells = [sub, c.name, c.quota || '额度待查', levelLabel, plankText, sourceText];
        cells.forEach((v, i) => {
          row.cells[i].title = v;
          if (i === 1) pick('.name>div').textContent = v;
          else if (i === 3) pick('.level-pill').textContent = v;
          else if (i === 5) pick('.main span').textContent = v;
          else row.cells[i].textContent = v;
        });
        pick('.more').setAttribute('aria-controls', 'detail-' + key);
        pick('.more').setAttribute('aria-label', c.name + ' 待核验详情');
        pick('[data-product]').textContent = c.name + ' · ' + sub;
        pick('[data-summary-text]').textContent = c.summary || cells[2];
        pick('[data-host]').textContent = c.domain + (c.use ? ' · 原标注：' + c.use : '');
        pick('[data-check]').textContent = plankText;
        pick('[data-at]').textContent = sourceName(c) + ' · ' + clock.format(new Date(c.seen)) + ' 采集';
        const link = block.querySelector('a')!;
        link.href = c.url;
        link.textContent = ({
          index: '查看目录原文', provider: '查看服务商资料', pack: '查看学生包',
          issuer: '查看活动原文', news: '查看第三方线索',
        })[c.source] + ' ↗';
        node = block;
        return block;
      }
      return {
        candidate: c, group, market: itemMarket, sub, name: c.name, levelCode, levelLabel,
        key, until: c.until, checked: NaN,
        words: [
          markets[itemMarket], categories[group][0], categories[group][1], sub,
          c.name, c.use, c.domain, c.cycle, c.quota, c.summary, limit, levelLabel, '待核验',
        ].join(' ').toLowerCase(),
        get body() { return mount(); },
        get row() { return mount().rows[0]; },
        get more() { return mount().querySelector<HTMLButtonElement>('button.more')!; },
      };
    }

    all.push(...candidates.map(createItem));
    const activeRows = new Set<Entry>();
    const expandedSubs = new Map<string, number>();
    const urlMarket = new URLSearchParams(location.search).get('market');
    let market: Market = urlMarket === 'overseas' || urlMarket === 'cn'
      ? urlMarket
      : ((this.dataset.market as Market) || defaultMarket);
    let tab: Group = resolveGroup(this.dataset.initial);
    let page = 1, order = 0;
    let beforeSearch: { tab: Group; market: Market } | undefined;
    let open: Entry | undefined;

    try {
      const raw = JSON.parse(localStorage.getItem(markKey) || '{}');
      for (const [key, value] of Object.entries(raw || {})) {
        if (!/^lead-[a-f0-9]{24}$/.test(key) || !value || typeof value !== 'object') continue;
        const { mark, fields } = value as { mark: unknown; fields: unknown };
        if ((mark === 'yes' || mark === 'no') && Array.isArray(fields) && fields.length === 5 &&
            fields.every(v => typeof v === 'string' && v.length <= 350)) {
          marks.set(key, { mark, fields });
        }
      }
    } catch { /* non-persistent context */ }

    function sortWithinSub(a: Entry, b: Entry): number {
      if (!!a.candidate !== !!b.candidate) return a.candidate ? 1 : -1;
      return capacityRank[a.levelCode] - capacityRank[b.levelCode];
    }

    function sortByFixedSubOrder(a: Entry, b: Entry): number {
      const subDiff = (subDimensionRank[a.sub] ?? 999) - (subDimensionRank[b.sub] ?? 999);
      if (subDiff !== 0) return subDiff;
      return sortWithinSub(a, b);
    }

    function buildFoldBody(sub: SubDimension, subRows: Entry[], shownCount: number): HTMLTableSectionElement {
      const tbody = document.createElement('tbody');
      tbody.className = 'sub-fold';
      tbody.dataset.foldSub = sub;
      const tr = document.createElement('tr');
      tr.className = 'fold-row';
      const td = document.createElement('td');
      td.colSpan = 7;
      const bar = document.createElement('div');
      bar.className = 'fold-bar';

      const rest = subRows.length - shownCount;
      if (rest > 0) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'fold-btn';
        expandBtn.dataset.expandSub = sub;
        const preview = subRows
          .slice(shownCount, shownCount + 2)
          .map(r => r.name)
          .join('、') + (rest > 2 ? ' 等' : '');
        const actionLabel = document.createElement('span');
        actionLabel.className = 'fold-action';
        actionLabel.textContent = shownCount > subPreviewSize
          ? `继续展开「${sub}」其余 ${rest} 项福利`
          : `展开「${sub}」其余 ${rest} 项福利`;
        const hint = document.createElement('span');
        hint.className = 'fold-hint';
        hint.textContent = `（${preview}）`;
        expandBtn.append(actionLabel, hint);
        bar.append(expandBtn);

        if (shownCount > subPreviewSize) {
          const collapseBtn = document.createElement('button');
          collapseBtn.type = 'button';
          collapseBtn.className = 'fold-btn is-collapse';
          collapseBtn.dataset.collapseSub = sub;
          collapseBtn.textContent = '收起已展开项';
          bar.append(collapseBtn);
        }
      } else {
        const collapseBtn = document.createElement('button');
        collapseBtn.type = 'button';
        collapseBtn.className = 'fold-btn is-collapse';
        collapseBtn.dataset.collapseSub = sub;
        collapseBtn.textContent = `收起「${sub}」其余 ${subRows.length - subPreviewSize} 项福利`;
        bar.append(collapseBtn);
      }

      td.append(bar);
      tr.append(td);
      tbody.append(tr);
      return tbody;
    }

    function expand(entry?: Entry) {
      if (open) {
        open.body.rows[1].hidden = true;
        open.row.classList.remove('open');
        open.more.setAttribute('aria-expanded', 'false');
        open.more.querySelector('span')!.textContent = '详情';
      }
      open = entry;
      if (!entry) return;
      entry.body.rows[1].hidden = false;
      entry.row.classList.add('open');
      entry.more.setAttribute('aria-expanded', 'true');
      entry.more.querySelector('span')!.textContent = '收起';
    }

    function reset() {
      page = 1;
      order = 0;
      subSelect.value = levelSelect.value = '';
      expandedSubs.clear();
      expand();
    }

    function choose(node: HTMLSelectElement, label: string, values: readonly string[]) {
      const value = node.value;
      const unique = Array.from(new Set(values));
      node.replaceChildren(new Option(label, ''), ...unique.map(v => new Option(v, v)));
      node.value = unique.includes(value) ? value : '';
      node.setAttribute('aria-label', label);
      node.parentElement!.querySelector('span')!.textContent = node.value || label;
      node.parentElement!.classList.toggle('on', !!node.value);
    }

    function render(followSearch = false) {
      const query = search.value.trim().toLowerCase();
      const words = query.split(/\s+/);
      const now = Date.now();
      const today = day.format(now);
      const current = all.filter(r => r.until > now);
      const filter = status.value;
      status.parentElement!.querySelector('span')!.textContent = status.selectedOptions[0].text;
      status.parentElement!.classList.toggle('on', !!filter);
      const mode = (r: Entry) => !filter || (filter === 'verified' ? !r.candidate :
        !!r.candidate && (filter === 'pending' || (filter === 'todo' ? !marks.has(r.key) : marks.get(r.key)?.mark === filter)));
      const poolAllMarkets = current.filter(r =>
        mode(r) &&
        (!only.checked || (Number.isFinite(r.checked) && day.format(r.checked) === today)) &&
        words.every(w => r.words.includes(w))
      );

      if (followSearch) {
        const inCurrentMarket = poolAllMarkets.filter(r => r.market === market);
        if (!inCurrentMarket.length && poolAllMarkets.length) {
          market = marketKeys.find(m => poolAllMarkets.some(r => r.market === m)) || market;
        }
      }

      for (const btn of marketBtns) {
        const m = btn.dataset.market as Market;
        btn.setAttribute('aria-pressed', String(market === m));
        btn.querySelector('.num')!.textContent = String(poolAllMarkets.filter(r => r.market === m).length);
      }

      const pool = poolAllMarkets.filter(r => r.market === market);
      const otherMarket: Market = market === 'cn' ? 'overseas' : 'cn';
      const otherPool = poolAllMarkets.filter(r => r.market === otherMarket);
      const inGroup = (group: Group) => pool.filter(r => r.group === group);
      if (followSearch && !inGroup(tab).length && pool.length) tab = groups.find(g => inGroup(g).length)!;

      for (const button of tabs) {
        const g = button.dataset.tab as Group;
        button.setAttribute('aria-selected', String(tab === g));
        button.tabIndex = tab === g ? 0 : -1;
        button.querySelector('.num')!.textContent = String(inGroup(g).length);
        if (tab === g) {
          const area = button.parentElement!;
          if (button.offsetLeft < area.scrollLeft || button.offsetLeft + button.offsetWidth > area.scrollLeft + area.clientWidth) {
            area.scrollLeft = button.offsetLeft - 10;
          }
        }
      }

      const labels = categories[tab];
      el('[role=tabpanel]').setAttribute('aria-labelledby', 'tab-' + tab);
      table.setAttribute('aria-label', markets[market] + labels[0] + '对照表');
      titles[1].setAttribute('aria-sort', order === 1 ? 'ascending' : order === -1 ? 'descending' : 'none');
      sort.classList.toggle('chosen', !!order);

      const list = inGroup(tab);
      const canonicalSubs = domainSubDimensions[tab];
      const availableLevels = (['L3', 'L2', 'L1', 'L0', 'pending'] as CapacityLevel[])
        .filter(code => list.some(r => r.levelCode === code))
        .map(code => capacityLabels[code]);
      choose(subSelect, '全部细分需求', canonicalSubs);
      choose(levelSelect, '全部承载水平', availableLevels);

      const rows = list.filter(r =>
        (!subSelect.value || r.sub === subSelect.value) &&
        (!levelSelect.value || r.levelLabel === levelSelect.value)
      );

      // Default L1 view groups strictly in fixed canonical L2 order with top-N preview per L2.
      const isGroupedMode = !subSelect.value && !query && order === 0;
      table.querySelectorAll('tbody.sub-fold').forEach(b => b.remove());
      for (const r of all) if (!r.candidate) r.body.classList.remove('sub-start');
      for (const r of activeRows) r.body.classList.remove('sub-start');

      let shown: Entry[] = [];
      const orderedBodies: HTMLTableSectionElement[] = [];
      let total = 1;

      if (isGroupedMode) {
        let groupIndex = 0;
        for (const sub of canonicalSubs) {
          const subRows = rows.filter(r => r.sub === sub).sort(sortWithinSub);
          if (!subRows.length) continue;
          const limit = expandedSubs.get(sub) ?? subPreviewSize;
          const slice = subRows.slice(0, limit);
          if (groupIndex > 0) slice[0].body.classList.add('sub-start');
          groupIndex += 1;
          shown.push(...slice);
          for (const r of slice) orderedBodies.push(r.body);
          if (subRows.length > subPreviewSize) {
            orderedBodies.push(buildFoldBody(sub as SubDimension, subRows, slice.length));
          }
        }
      } else {
        if (order) {
          rows.sort((a, b) => order * a.name.localeCompare(b.name, 'zh-CN'));
        } else {
          rows.sort(sortByFixedSubOrder);
        }
        total = Math.max(1, Math.ceil(rows.length / pageSize));
        page = Math.max(1, Math.min(page, total));
        shown = rows.slice((page - 1) * pageSize, page * pageSize);
        for (const r of shown) orderedBodies.push(r.body);
      }

      if (open && !shown.includes(open)) expand();
      const visible = new Set(shown);
      for (const r of activeRows) if (!visible.has(r)) r.body.remove();
      activeRows.clear();
      for (const r of all) {
        if (!r.candidate) {
          const hide = !visible.has(r);
          if (r.body.hidden !== hide) r.body.hidden = hide;
        }
      }
      const pendingShown = shown.filter(r => r.candidate).length;
      titles[5].textContent = pendingShown === 0 ? '超额后' : pendingShown === shown.length ? '来源 / 标记' : '超额后 / 来源';
      exportBtn.hidden = !marks.size;
      exportBtn.textContent = '导出我的核验记录 (' + marks.size + ')';

      for (const r of shown) {
        if (r.candidate) {
          activeRows.add(r);
          r.body.hidden = false;
          const mark = marks.get(r.key)?.mark;
          r.row.querySelector('.main span')!.textContent = mark === 'yes' ? '我标可用' : mark === 'no' ? '我标不可用' : r.row.cells[5].title;
          r.body.querySelectorAll<HTMLButtonElement>('[data-mark]').forEach(btn => {
            if (btn.dataset.mark) btn.setAttribute('aria-pressed', String(btn.dataset.mark === mark));
            else btn.hidden = !mark;
          });
        }
      }

      const prior = Array.from(table.tBodies).filter(b => !b.hidden);
      if (orderedBodies.length !== prior.length || orderedBodies.some((b, i) => b !== prior[i])) {
        table.append(...orderedBodies);
      }

      const pending = rows.filter(r => r.candidate).length;
      el('.count').textContent = pending
        ? (rows.length === pending ? pending + ' 待核验' : (rows.length - pending) + ' 已核 · ' + pending + ' 待核')
        : rows.length + ' 项已核验';
      el('[data-live]').textContent = markets[market] + ' · ' + labels[0] + '，' + rows.length + ' 项';
      el('.notice').hidden = !(query || subSelect.value || levelSelect.value);
      const otherHint = otherPool.length ? '（' + markets[otherMarket] + '另有 ' + otherPool.length + ' 项）' : '';
      el('.notice span').textContent = (query ? markets[market] + '共匹配 ' + pool.length + ' 项' + otherHint + '，' : '') + '当前显示 ' + rows.length + ' 项';
      table.hidden = !rows.length;
      empty.hidden = !!rows.length;

      const filtered = !!(query || subSelect.value || levelSelect.value || filter || only.checked);
      const otherMatchingSub = subSelect.value
        ? otherPool.filter(r => r.group === tab && r.sub === subSelect.value).length
        : 0;
      const otherInTab = subSelect.value ? otherMatchingSub : otherPool.filter(r => r.group === tab).length;
      const canSwitchMarket = !rows.length && (otherInTab > 0 || (filtered && otherPool.length > 0));
      const selectedSub = subSelect.value as SubDimension | '';
      const subAdvice = market === 'cn' && selectedSub ? subDimensionEmptyAdvice[selectedSub] : undefined;
      const tabDesertAdvice = market === 'cn' && !selectedSub && !query && tab === 'reach'
        ? subDimensionEmptyAdvice['手机短信验证码']
        : undefined;

      el('.empty h2').textContent = selectedSub
        ? markets[market] + '暂无「' + selectedSub + '」免费资源'
        : filtered
          ? markets[market] + '没有符合条件的服务'
          : markets[market] + '暂无「' + labels[0] + '」收录';
      el('.empty p').textContent = subAdvice || tabDesertAdvice || (filtered
        ? (otherInTab
          ? '「' + markets[otherMarket] + '」同维度下收录了 ' + otherInTab + ' 项服务，也可放宽筛选条件。'
          : otherPool.length
            ? '「' + markets[otherMarket] + '」中有 ' + otherPool.length + ' 项匹配结果，也可放宽筛选条件。'
            : '试试其他关键词或放宽筛选条件。')
        : (otherInTab
          ? '「' + markets[otherMarket] + '」该需求维度下收录了 ' + otherInTab + ' 项服务。'
          : '新条目核验通过后会在这里展示。'));
      el('[data-brevo]').hidden = !query.includes('brevo');
      switchMarketBtn.hidden = !canSwitchMarket;
      if (canSwitchMarket) {
        const switchCount = otherInTab || otherPool.length;
        switchMarketBtn.textContent = '切换到' + markets[otherMarket] + '查看 (' + switchCount + ')';
      }
      el<HTMLButtonElement>('.empty [data-reset]').textContent = filtered ? '清空筛选' : '浏览其他需求维度';

      el('.pages').hidden = isGroupedMode || total === 1;
      el('.pages span').textContent = page + ' / ' + total;
      el<HTMLButtonElement>('[data-turn="-1"]').disabled = page <= 1;
      el<HTMLButtonElement>('[data-turn="1"]').disabled = page >= total;
      const stamps = rows.map(r => r.checked).filter(Number.isFinite);
      const last = stamps.length ? ' · 最近核验 ' + clock.format(Math.max(...stamps)) : '';
      el('[data-summary]').textContent = domainGuidance[tab] + last;
    }

    function selectTab(g: Group) {
      reset();
      if (!search.value) beforeSearch = undefined;
      tab = g;
      render();
    }

    function selectMarket(m: Market) {
      if (market === m) return;
      page = 1;
      order = 0;
      levelSelect.value = '';
      expandedSubs.clear();
      expand();
      if (!search.value) beforeSearch = undefined;
      market = m;
      render();
    }

    tabs.forEach(b => b.addEventListener('click', () => selectTab(b.dataset.tab as Group), options));
    marketBtns.forEach(b => b.addEventListener('click', () => selectMarket(b.dataset.market as Market), options));

    el('.tabs').addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const index = e.key === 'Home' ? 0 : e.key === 'End' ? groups.length - 1 :
        (groups.indexOf(tab) + (e.key === 'ArrowLeft' ? -1 : 1) + groups.length) % groups.length;
      selectTab(groups[index]);
      tabs[index].focus({ preventScroll: true });
    }, options);

    search.addEventListener('input', () => {
      if (search.value && !beforeSearch) beforeSearch = { tab, market };
      if (!search.value && beforeSearch) {
        tab = beforeSearch.tab;
        market = beforeSearch.market;
        beforeSearch = undefined;
      }
      reset();
      render(true);
    }, options);

    only.addEventListener('change', () => { if (only.checked) status.value = ''; reset(); render(true); }, options);
    status.addEventListener('change', () => { only.checked = false; reset(); render(true); }, options);

    const notify = (text: string) => {
      toast.textContent = text;
      toast.classList.add('is-on');
      clearTimeout(this.toastTimer);
      this.toastTimer = window.setTimeout(() => toast.classList.remove('is-on'), 1900);
    };

    exportBtn.addEventListener('click', () => {
      const data = Array.from(marks, ([key, { fields, mark }]) => [key, ...fields, mark === 'yes' ? '可用' : '不可用']);
      const csv = toCsv([['编号', '需求维度', '名称', '域名', '来源', '标记时间（北京时间）', '我的核验'], ...data]);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = '福利核验-' + day.format(Date.now()) + '.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    }, options);

    for (const node of [subSelect, levelSelect]) {
      node.addEventListener('change', () => { page = 1; expandedSubs.clear(); expand(); render(); }, options);
    }

    document.addEventListener('keydown', e => {
      if (e.key !== '/' || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))) return;
      e.preventDefault();
      search.focus();
    }, options);

    this.addEventListener('click', e => {
      if (!(e.target instanceof Element)) return;
      const button = e.target.closest('button');
      if (button?.dataset.expandSub) {
        const sub = button.dataset.expandSub;
        const cur = expandedSubs.get(sub) ?? subPreviewSize;
        expandedSubs.set(sub, cur + expandStep);
        render();
        return;
      }
      if (button?.dataset.collapseSub) {
        const sub = button.dataset.collapseSub;
        expandedSubs.delete(sub);
        if (open?.sub === sub) expand();
        render();
        return;
      }
      if (button?.matches('[data-mark]') && open?.candidate) {
        const mark = button.dataset.mark;
        if (mark === 'yes' || mark === 'no') {
          marks.set(open.key, {
            mark,
            fields: [categories[open.group][0] + ' / ' + open.sub, open.name, open.candidate.domain, open.candidate.url, clock.format(new Date())],
          });
        } else {
          marks.delete(open.key);
        }
        let stored = true;
        try { localStorage.setItem(markKey, JSON.stringify(Object.fromEntries(marks))); } catch { stored = false; }
        render();
        notify((mark ? '已记录个人核验' : '已清除标记') + (stored ? ' · 仅当前浏览器' : ' · 仅本次访问有效'));
        return;
      }
      if (button?.matches('[data-guide]')) return dialog.showModal();
      if (button?.closest('dialog')) return dialog.close();
      if (button === switchMarketBtn) {
        const targetMarket: Market = market === 'cn' ? 'overseas' : 'cn';
        const keepSub = subSelect.value;
        page = 1;
        order = 0;
        levelSelect.value = '';
        expandedSubs.clear();
        expand();
        market = targetMarket;
        subSelect.value = keepSub;
        if ((search.value || status.value || only.checked) && !keepSub) {
          render(true);
        } else {
          render();
        }
        return;
      }
      if (button?.matches('[data-reset]')) {
        const wasFiltered = !!(search.value || subSelect.value || levelSelect.value || status.value || only.checked);
        search.value = '';
        only.checked = false;
        status.value = '';
        if (beforeSearch) {
          market = beforeSearch.market;
          tab = beforeSearch.tab;
          beforeSearch = undefined;
        }
        if (button.closest('.empty') && !wasFiltered) {
          const nextGroup = groups.find(g => all.some(r => r.market === market && r.group === g && r.until > Date.now()));
          if (nextGroup) tab = nextGroup;
        }
        reset();
        render(true);
        return;
      }
      if (button?.dataset.turn) {
        page += Number(button.dataset.turn);
        render();
        table.scrollIntoView({ block: 'start' });
        sort.focus({ preventScroll: true });
        return;
      }
      if (button === sort) {
        order = order === 1 ? -1 : order === -1 ? 0 : 1;
        page = 1;
        render();
        return;
      }
      const row = e.target.closest('.entry');
      if (!row) return;
      const entry = all.find(r => r.key === row.parentElement?.dataset.key)!;
      if (button || window.getSelection()?.isCollapsed) {
        expand(open === entry ? undefined : entry);
        if (open) open.body.scrollIntoView({ block: 'nearest' });
      }
    }, options);

    function visitHash() {
      const target = all.find(r => (r.candidate ? r.key : r.row.id) === location.hash.slice(1) && r.until > Date.now());
      if (!target) return;
      search.value = '';
      only.checked = false;
      status.value = '';
      beforeSearch = undefined;
      reset();
      market = target.market;
      tab = target.group;
      const sameSub = all
        .filter(r => r.market === market && r.group === tab && r.sub === target.sub && r.until > Date.now())
        .sort(sortWithinSub);
      const subIdx = sameSub.indexOf(target);
      if (subIdx >= subPreviewSize) {
        expandedSubs.set(target.sub, subIdx + expandStep);
      }
      render();
      expand(target);
      target.body.scrollIntoView({ block: 'center' });
    }

    const refresh = () => render();
    window.addEventListener('hashchange', visitHash, options);
    window.addEventListener('pageshow', refresh, options);
    document.addEventListener('visibilitychange', refresh, options);
    this.timer = window.setInterval(refresh, 60000);
    render(!!urlMarket);
    visitHash();
  }
}

if (!customElements.get('deal-board')) customElements.define('deal-board', DealBoard);
