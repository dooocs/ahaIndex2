import { emptyMessage, isCurrent } from '../lib/deals';
function refreshDeals() {
  const root = document.querySelector<HTMLElement>('[data-catalog]');
  if (!root) return;
  const until = Number(root.dataset.until);
  const now = Date.now();
  let count = 0;
  for (const el of root.querySelectorAll<HTMLElement>('[data-offer]')) {
    el.hidden = !isCurrent(until, el.dataset.end || null, now);
    if (!el.hidden) count++;
  }
  const summary = root.querySelector<HTMLElement>('[data-count]');
  if (summary) summary.textContent = count + ' 项可领';
  const empty = root.querySelector<HTMLElement>('[data-empty]');
  if (empty) {
    empty.hidden = count > 0;
    empty.textContent = emptyMessage(root.dataset.checked || null, until, now);
  }
}
refreshDeals();
document.addEventListener('astro:page-load', refreshDeals);
window.addEventListener('pageshow', refreshDeals);
document.addEventListener('visibilitychange', refreshDeals);
window.setInterval(refreshDeals, 60000);
