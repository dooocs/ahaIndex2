// Client-side progressive refresh for the homepage 24H 动态 sidebar:
// 1. Updates relative timestamps ("刚刚", "25m", "3h", "12-27") against real client clock.
// 2. Silently fetches /feed/preview.json (updated hourly by feed-deploy) so the
//    homepage right column stays fresh between daily full/homepage builds without CLS.

interface PreviewItem {
  id: string;
  href: string;
  displayName: string;
  tag: string;
  publishedAt: string;
  timeLabel: string;
  excerpt: string;
  mediaTag: string | null;
}

interface PreviewPayload {
  v: number;
  generatedAt: string;
  isLive24h: boolean;
  recentCount: number;
  heading: string;
  kicker: string;
  ctaLabel: string;
  items: PreviewItem[];
}

const BEIJING_MD = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
});

function formatClientRelativeTime(iso: string, nowMs: number): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diff = nowMs - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.max(1, Math.floor(diff / 60_000))}m`;
  if (diff < 24 * 3_600_000) return `${Math.floor(diff / 3_600_000)}h`;
  const parts = Object.fromEntries(BEIJING_MD.formatToParts(new Date(ts)).map((p) => [p.type, p.value]));
  return `${parts.month}-${parts.day}`;
}

function refreshTimestamps(root: HTMLElement, nowMs: number) {
  for (const el of root.querySelectorAll<HTMLTimeElement>('time[data-home-feed-time]')) {
    const dt = el.getAttribute('datetime') || '';
    const next = formatClientRelativeTime(dt, nowMs);
    if (next) el.textContent = next;
  }
}

function buildItemNode(item: PreviewItem, nowMs: number): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'home-feed-row';

  const link = document.createElement('a');
  link.className = 'home-feed-item';
  link.href = item.href || '/feed';
  link.setAttribute('data-astro-reload', '');

  const meta = document.createElement('div');
  meta.className = 'home-feed-meta';

  const bullet = document.createElement('span');
  bullet.className = 'home-feed-bullet';
  bullet.setAttribute('aria-hidden', 'true');
  meta.appendChild(bullet);

  const author = document.createElement('strong');
  author.className = 'home-feed-author';
  author.textContent = item.displayName;
  meta.appendChild(author);

  if (item.tag) {
    const tag = document.createElement('span');
    tag.className = 'home-feed-tag';
    tag.textContent = item.tag;
    meta.appendChild(tag);
  }

  if (item.mediaTag) {
    const media = document.createElement('span');
    media.className = 'home-feed-media';
    media.textContent = item.mediaTag;
    meta.appendChild(media);
  }

  const time = document.createElement('time');
  time.className = 'home-feed-time';
  time.setAttribute('datetime', item.publishedAt);
  time.setAttribute('data-home-feed-time', '');
  time.textContent = formatClientRelativeTime(item.publishedAt, nowMs) || item.timeLabel;
  meta.appendChild(time);

  const excerpt = document.createElement('p');
  excerpt.className = 'home-feed-excerpt';
  excerpt.textContent = item.excerpt;

  link.appendChild(meta);
  link.appendChild(excerpt);
  li.appendChild(link);
  return li;
}

async function initHomeFeed() {
  const root = document.querySelector<HTMLElement>('[data-home-feed]');
  if (!root || root.dataset.bound === 'true') return;
  root.dataset.bound = 'true';

  const nowMs = Date.now();
  refreshTimestamps(root, nowMs);

  try {
    const res = await fetch('/feed/preview.json', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return;
    const data = (await res.json()) as PreviewPayload;
    if (data?.v !== 1 || !Array.isArray(data.items) || data.items.length === 0) return;

    const list = root.querySelector<HTMLOListElement>('[data-home-feed-list]');
    if (!list) return;

    const currentSig = root.getAttribute('data-feed-sig') || '';
    const nextSig = data.items.map((item) => item.id).join(',');

    const heading = root.querySelector<HTMLElement>('[data-home-feed-heading]');
    const kicker = root.querySelector<HTMLElement>('[data-home-feed-kicker]');
    const cta = root.querySelector<HTMLElement>('[data-home-feed-cta]');
    const dot = root.querySelector<HTMLElement>('[data-home-feed-dot]');

    if (heading && data.heading) heading.textContent = data.heading;
    if (kicker && data.kicker) kicker.textContent = data.kicker;
    if (cta && data.ctaLabel) cta.textContent = data.ctaLabel;
    if (dot) dot.toggleAttribute('hidden', !data.isLive24h);

    if (nextSig !== currentSig) {
      const latestNow = Date.now();
      const maxSlots = Number(root.getAttribute('data-feed-slots')) || data.items.length;
      const nodes = data.items.slice(0, maxSlots).map((item) => buildItemNode(item, latestNow));
      list.replaceChildren(...nodes);
      root.setAttribute('data-feed-sig', nextSig);
    } else {
      refreshTimestamps(root, Date.now());
    }
  } catch {
    // Offline or static audit preview without /feed/preview.json: keep SSR snapshot.
  }
}

initHomeFeed();
