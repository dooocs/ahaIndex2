// Progressive reveal for the Weekly Intelligence list on /:
// shows the first N (5) briefing cards on load, and toggles the remaining cards on click.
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

initBriefingReveal();
document.addEventListener('astro:page-load', initBriefingReveal);
