import { analyticsEnabled, getSiteSession, saveSiteSession, trackArticleEvent, trackSiteEvent } from '../lib/site-analytics.ts';

const VISIBLE_TARGET_MS = 15_000;
const trackedImpressions = new Set<string>();
let activePage = false;
let transitionReferrer: string | undefined;
let diagnosticInteractionSent = false;
let visibleStartedAt: number | undefined;
let visibleTimer: number | undefined;
let searchTimer: number | undefined;

function trackGaDiagnosticEvent(eventName: 'ai_human_interaction' | 'ai_visible_15s', params: Record<string, string | number>) {
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (!analyticsEnabled() || !gtag) return false;
  try {
    gtag('event', eventName, {
      page_path: window.location.pathname,
      page_location: window.location.href,
      ...params,
    });
    return true;
  } catch { return false; }
}

function flushVisibleTime() {
  window.clearTimeout(visibleTimer);
  visibleTimer = undefined;
  if (visibleStartedAt === undefined) return;
  const elapsed = Math.max(0, performance.now() - visibleStartedAt);
  visibleStartedAt = undefined;
  const session = getSiteSession();
  if (session.visibleSent) return;
  session.visibleMs = Math.min(VISIBLE_TARGET_MS, session.visibleMs + elapsed);
  if (session.visibleMs >= VISIBLE_TARGET_MS) {
    session.visibleSent = trackGaDiagnosticEvent('ai_visible_15s', { visible_seconds: 15 });
  }
  saveSiteSession(session);
}

function resumeVisibleTime() {
  if (!activePage || document.visibilityState !== 'visible' || visibleStartedAt !== undefined) return;
  const session = getSiteSession();
  if (session.visibleSent) return;
  visibleStartedAt = performance.now();
  const remaining = VISIBLE_TARGET_MS - session.visibleMs;
  if (remaining <= 0) {
    flushVisibleTime();
    return;
  }
  visibleTimer = window.setTimeout(() => {
    flushVisibleTime();
    // Browsers may run a timer just before its deadline.
    if (getSiteSession().visibleMs < VISIBLE_TARGET_MS) resumeVisibleTime();
  }, Math.ceil(remaining));
}

function handleDiagnosticInteraction(event: Event) {
  if (!activePage || diagnosticInteractionSent) return;
  diagnosticInteractionSent = trackGaDiagnosticEvent('ai_human_interaction', { interaction_type: event.type });
}

document.addEventListener('click', event => {
  const link = (event.target as Element)?.closest<HTMLElement>('[data-portal-event]');
  const type = link?.dataset.portalEvent;
  if (type === 'subscribe_click') trackSiteEvent(type, { channel: 'rss', placement: location.pathname });
  if (type === 'membership_cta_click') trackSiteEvent(type, { placement: location.pathname });
});

function handleSearchInput(event: Event) {
  const input = event.target;
  if (!activePage || !(input instanceof HTMLInputElement) || !input.hasAttribute('data-site-search')) return;
  window.clearTimeout(searchTimer);
  const query = input.value.trim();
  if (!query || (event as InputEvent).isComposing) return;
  searchTimer = window.setTimeout(() => {
    if (activePage && input.isConnected && input.value.trim() === query) {
      trackSiteEvent('search_query', { query, section: input.dataset.siteSearch });
    }
  }, 800);
}

// An impression is recorded only after a card has stayed >= 50% in the
// viewport, with the tab visible, for IMPRESSION_DWELL_MS without interruption.
// Leaving the viewport or hiding the tab cancels the pending timer; the dwell
// restarts from zero when the card becomes visible again.
const IMPRESSION_DWELL_MS = 5000;
const IMPRESSION_THRESHOLD = 0.5;

let impressionObserver: IntersectionObserver | undefined;
const pendingImpressions = new Map<HTMLElement, number>();
const visibleCards = new Set<HTMLElement>();

function impressionKey(el: HTMLElement) {
  return `${el.dataset.itemId}-${el.dataset.snapshotDate}`;
}

function cancelPendingImpression(el: HTMLElement) {
  const timer = pendingImpressions.get(el);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    pendingImpressions.delete(el);
  }
}

function schedulePendingImpression(el: HTMLElement) {
  if (pendingImpressions.has(el) || document.visibilityState !== 'visible') return;
  const key = impressionKey(el);
  if (trackedImpressions.has(key)) return;

  const timer = window.setTimeout(() => {
    pendingImpressions.delete(el);
    if (!visibleCards.has(el) || document.visibilityState !== 'visible') return;
    if (trackedImpressions.has(key)) return;
    trackedImpressions.add(key);
    trackArticleEvent(el.dataset.itemId!, el.dataset.snapshotDate!, 'impression');
    visibleCards.delete(el);
    impressionObserver?.unobserve(el);
  }, IMPRESSION_DWELL_MS);
  pendingImpressions.set(el, timer);
}

function handleImpressionVisibilityChange() {
  if (document.visibilityState === 'visible') {
    visibleCards.forEach((el) => schedulePendingImpression(el));
  } else {
    pendingImpressions.forEach((_, el) => cancelPendingImpression(el));
  }
}

function clearImpressionTracking() {
  impressionObserver?.disconnect();
  pendingImpressions.forEach((_, el) => cancelPendingImpression(el));
  visibleCards.clear();
}

function initImpressionTracking() {
  clearImpressionTracking();
  if (!('IntersectionObserver' in window)) return;
  const cards = document.querySelectorAll<HTMLElement>('[data-track-impression="true"][data-item-id][data-snapshot-date]');

  impressionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting && entry.intersectionRatio >= IMPRESSION_THRESHOLD) {
          visibleCards.add(el);
          schedulePendingImpression(el);
        } else {
          visibleCards.delete(el);
          cancelPendingImpression(el);
        }
      });
    },
    { threshold: IMPRESSION_THRESHOLD },
  );

  cards.forEach((card) => {
    if (!trackedImpressions.has(impressionKey(card))) impressionObserver!.observe(card);
  });
}

function initClickOriginalTracking() {
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-event="click_original"]');
    if (!el) return;
    const itemId = el.dataset.itemId;
    const snapshotDate = el.dataset.snapshotDate;
    if (itemId && snapshotDate) {
      trackArticleEvent(itemId, snapshotDate, 'click_original');
    }
  });
}

function initClickTracking() {
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-event="click_article"]');
    if (!el) return;
    const itemId = el.dataset.itemId;
    const snapshotDate = el.dataset.snapshotDate;
    if (itemId && snapshotDate) {
      trackArticleEvent(itemId, snapshotDate, 'click');
    }
  });

  document.addEventListener('aha:modal-opened', ((e: CustomEvent) => {
    const { item_id, snapshot_date } = e.detail;
    if (item_id && snapshot_date) {
      trackArticleEvent(item_id, snapshot_date, 'click');
    }
  }) as EventListener);
}

function leavePage() {
  flushVisibleTime();
  activePage = false;
  window.clearTimeout(searchTimer);
  clearImpressionTracking();
}

function enterPage() {
  if (activePage || !analyticsEnabled()) return;
  activePage = true;
  diagnosticInteractionSent = false;
  trackSiteEvent('page_view', { referrer: transitionReferrer ?? document.referrer });
  transitionReferrer = undefined;
  resumeVisibleTime();
  initImpressionTracking();
}

document.addEventListener('astro:before-swap', () => {
  transitionReferrer = analyticsEnabled() ? window.location.href : '';
  leavePage();
});
document.addEventListener('astro:page-load', enterPage);
window.addEventListener('pagehide', leavePage);
window.addEventListener('pageshow', event => {
  if (event.persisted) enterPage();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') resumeVisibleTime();
  else flushVisibleTime();
  if (activePage) handleImpressionVisibilityChange();
});
document.addEventListener('aha:content-rendered', () => {
  if (activePage) initImpressionTracking();
});
for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
  document.addEventListener(type, handleDiagnosticInteraction, { passive: true });
}
document.addEventListener('input', handleSearchInput);
document.addEventListener('compositionend', handleSearchInput);
initClickOriginalTracking();
initClickTracking();
