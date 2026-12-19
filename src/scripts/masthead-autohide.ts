// Masthead auto-hide: the masthead sticks to the top, slides away while the
// reader scrolls down and comes back as soon as they scroll up. Under 840px
// only the tab row comes back (the brand row stays tucked away).
//
// It publishes how much of the masthead currently covers the viewport as
// `--hdr-offset` on <html>, so other sticky pieces (side panels, table heads)
// sit just below it instead of underneath it.

const TRAVEL = 8; // px of travel in one direction before the masthead reacts
const PEEK_QUERY = '(max-width: 840px)';

let lastY = 0;
let travel = 0;
let hidden = false;
let frame = 0;

const current = () => document.querySelector<HTMLElement>('.masthead[data-autohide]');

function peekShift(head: HTMLElement) {
  if (!matchMedia(PEEK_QUERY).matches) return 0;
  const nav = head.querySelector<HTMLElement>('.site-nav');
  return nav ? Math.round(nav.getBoundingClientRect().top - head.getBoundingClientRect().top) : 0;
}

function apply(head: HTMLElement, y: number) {
  const height = head.offsetHeight;
  const atTop = y <= height;
  if (atTop) hidden = false;

  // Hidden: slide fully out (+1px for the hairline). Back while scrolled: on
  // phones, show only the tab row.
  const shift = hidden ? height + 1 : atTop ? 0 : peekShift(head);
  head.style.setProperty('--masthead-y', `${-shift}px`);
  head.classList.toggle('is-stuck', !atTop && !hidden);
  head.classList.toggle('is-hidden', hidden);
  document.documentElement.style.setProperty('--hdr-offset', `${Math.max(0, height - shift)}px`);
}

function update() {
  frame = 0;
  const head = current();
  if (!head) return;
  const y = Math.max(0, window.scrollY);
  const delta = y - lastY;
  lastY = y;

  // Reset the travel when the direction changes, so jitter does not toggle it.
  travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
  if (travel > TRAVEL && y > head.offsetHeight) hidden = true;
  else if (travel < -TRAVEL) hidden = false;

  apply(head, y);
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}

function init() {
  const head = current();
  if (!head) {
    document.documentElement.style.removeProperty('--hdr-offset');
    return;
  }
  lastY = Math.max(0, window.scrollY);
  travel = 0;
  hidden = false;
  apply(head, lastY);

  if (head.dataset.autohideBound) return;
  head.dataset.autohideBound = '';
  // Keyboard users tabbing into a hidden masthead get it back.
  head.addEventListener('focusin', () => {
    hidden = false;
    apply(head, Math.max(0, window.scrollY));
  });
}

window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', () => {
  const head = current();
  if (head) apply(head, Math.max(0, window.scrollY));
});
document.addEventListener('astro:page-load', init);
if (document.readyState !== 'loading') init();
else document.addEventListener('DOMContentLoaded', init);
