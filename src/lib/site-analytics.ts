import { randomUuid } from './browser-compat.ts';
import { trackingSupabase } from './consolidated-supabase.ts';

const VISITOR_COOKIE = 'aha_briefing_uid';
const SESSION_KEY = 'aha_site_session_v1';
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

interface SiteSession {
  id: string;
  visibleMs: number;
  visibleSent: boolean;
}

let memorySession: SiteSession | undefined;
let memoryVisitor = '';
let sessionWriteFailed = false;

export function analyticsEnabled() {
  return !document.querySelector(
    'body[data-analytics-disabled], [data-community] [data-view="login"], [data-community] [data-view="callback"], [data-community] [data-view="account"], [data-community] [data-view="editor"], [data-blog-view="edit"]',
  );
}

export function saveSiteSession(session: SiteSession) {
  memorySession = session;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    sessionWriteFailed = false;
  } catch {
    // The old value can remain readable after a quota error.
    sessionWriteFailed = true;
  }
}

export function getSiteSession(): SiteSession {
  // A restored back/forward-cache document can have an older in-memory copy.
  if (sessionWriteFailed && memorySession) return memorySession;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    const stored = raw && JSON.parse(raw);
    if (stored && typeof stored.id === 'string' && UUID.test(stored.id) && Number.isFinite(stored.visibleMs) &&
        stored.visibleMs >= 0 && typeof stored.visibleSent === 'boolean') {
      memorySession = stored;
      return stored;
    }
  } catch { /* A disabled or invalid store still permits in-page measurement. */ }
  if (memorySession) return memorySession;
  const session = { id: randomUuid(), visibleMs: 0, visibleSent: false };
  saveSiteSession(session);
  return session;
}

function visitorId() {
  const prefix = VISITOR_COOKIE + '=';
  try {
    const cookie = document.cookie.split(';').map(value => value.trim()).find(value => value.startsWith(prefix));
    const id = cookie?.slice(prefix.length);
    if (id && UUID.test(id)) return id;
  } catch { /* Cookies can be blocked independently of session storage. */ }
  if (!memoryVisitor) {
    memoryVisitor = randomUuid();
    try {
      document.cookie = prefix + memoryVisitor + ';Max-Age=31536000;Path=/;SameSite=None;Secure';
    } catch { /* Keep the same visitor for this document. */ }
  }
  return memoryVisitor;
}

function postEvent(table: 'site_events' | 'user_events', makeRow: () => Record<string, unknown>) {
  try {
    if (!analyticsEnabled()) return;
    const dest = trackingSupabase(
      document.querySelector<HTMLMetaElement>('meta[name="aha-supabase-tracking-origin"]')?.content,
      document.querySelector<HTMLMetaElement>('meta[name="aha-supabase-tracking-key"]')?.content,
    );
    if (!dest) return;
    void fetch(dest.origin + '/rest/v1/' + table, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: dest.key,
        ...(!dest.key.startsWith('sb_publishable_') ? { Authorization: 'Bearer ' + dest.key } : {}),
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(makeRow()),
    }).catch(() => {});
  } catch { /* Reporting is best-effort, including during page teardown. */ }
}

export function trackArticleEvent(itemId: string, snapshotDate: string, eventType: 'impression' | 'click' | 'click_original') {
  if (!itemId || !snapshotDate) return;
  postEvent('user_events', () => ({
    item_id: itemId, snapshot_date: snapshotDate, event_type: eventType, user_id: visitorId(),
  }));
}

type SiteEventType = 'page_view' | 'search_query' | 'paywall_view' | 'membership_cta_click' | 'subscribe_click';
interface SiteEventPayload {
  referrer?: string;
  query?: string;
  section?: string;
  slug?: string;
  placement?: string;
  channel?: string;
}

function referrerOf(value: string | undefined, page: URL) {
  if (!value) return null;
  try {
    const from = new URL(value);
    if (from.protocol !== 'http:' && from.protocol !== 'https:') return null;
    return (from.origin === page.origin ? from.origin + from.pathname : from.origin).slice(0, 2048);
  } catch { return null; }
}

export function trackSiteEvent(eventType: SiteEventType, payload: SiteEventPayload = {}) {
  if (eventType === 'search_query' && !payload.query?.trim()) return;
  postEvent('site_events', () => {
    const page = new URL(window.location.href);
    const details: Record<string, string> = {};
    for (const key of ['query', 'section', 'slug', 'placement', 'channel'] as const) {
      const value = payload[key]?.trim();
      if (value) details[key] = value.slice(0, 200);
    }
    return {
      event_type: eventType,
      uid: visitorId(),
      session_id: getSiteSession().id,
      path: page.pathname.slice(0, 2048),
      referrer: eventType === 'page_view' ? referrerOf(payload.referrer ?? document.referrer, page) : null,
      utm_source: page.searchParams.get('utm_source')?.slice(0, 128) || null,
      utm_medium: page.searchParams.get('utm_medium')?.slice(0, 128) || null,
      payload: details,
    };
  });
}
