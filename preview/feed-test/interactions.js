(() => {
  const root = document.getElementById('daily-break-preview');
  if (!root) return;
  const current = root.querySelector('[data-tea-current]');
  const select = root.querySelector('select');
  const templates = new Map([...root.querySelectorAll('template')].map(t => [t.dataset.teaTemplate,t]));
  function choose(date) {
    const t = templates.get(date);
    if (!t) return;
    current.replaceChildren(t.content.cloneNode(true));
    select.value = date;
  }
  const day = new URLSearchParams(location.search).get('day');
  if (day && templates.has(day)) choose(day);
  select.addEventListener('change', () => {
    choose(select.value);
    const url = new URL(location.href);
    url.searchParams.set('day',select.value);
    history.replaceState(null,'',url);
  });
  const filter = document.querySelector('[data-feed-filter]');
  const note = document.querySelector('.feed-test-note');
  if (filter) {
    function syncFilter() {root.hidden = !filter.hidden; note.hidden = !filter.hidden; note.style.display = filter.hidden ? '' : 'none';}
    new MutationObserver(syncFilter).observe(filter,{attributes:true,attributeFilter:['hidden']});
    syncFilter();
  }
})();
