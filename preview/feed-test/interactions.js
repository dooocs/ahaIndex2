(() => {
  const root = document.getElementById('daily-break-preview');
  if (!root) return;
  const current = root.querySelector('[data-tea-current]');
  const dayPicker = root.querySelector('#tea-preview-date');
  const viewPicker = root.querySelector('#tea-preview-view');
  const templates = new Map([...root.querySelectorAll('template')].map(t => [t.dataset.teaTemplate, t]));
  const defaultDay = root.dataset.feedTestPreview;

  function show(day, view) {
    const selectedDay = templates.has(day) ? day : defaultDay;
    if (current.firstElementChild.dataset.breakDate !== selectedDay) {
      current.replaceChildren(templates.get(selectedDay).content.cloneNode(true));
    }
    dayPicker.value = selectedDay;
    root.dataset.view = view === 'framed' ? 'framed' : 'immersive';
    viewPicker.value = root.dataset.view;
  }

  function readUrl() {
    const params = new URLSearchParams(location.search);
    show(params.get('day'), params.get('view'));
  }
  function change() {
    show(dayPicker.value, viewPicker.value);
    const url = new URL(location.href);
    if (dayPicker.value === defaultDay) url.searchParams.delete('day');
    else url.searchParams.set('day', dayPicker.value);
    if (viewPicker.value === 'immersive') url.searchParams.delete('view');
    else url.searchParams.set('view', 'framed');
    history.replaceState(history.state, '', url);
  }
  readUrl();
  dayPicker.addEventListener('change', change);
  viewPicker.addEventListener('change', change);
  window.addEventListener('popstate', readUrl);

  const filter = document.querySelector('[data-feed-filter]');
  if (filter) {
    function syncFilter() { root.hidden = !filter.hidden; }
    new MutationObserver(syncFilter).observe(filter, { attributes: true, attributeFilter: ['hidden'] });
    syncFilter();
  }
})();
