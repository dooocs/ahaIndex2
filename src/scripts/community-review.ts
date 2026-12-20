import { LogOut, RefreshCw, createElement } from 'lucide';
import { timeoutSignal } from '../lib/browser-compat';
import { communityClient } from '../lib/community-client';
import { community } from '../lib/community-config';
import { communityStorageKey } from '../lib/community-model';
import { explainReviewError, ownerReviewRequest, type ReviewAccessResponse } from '../lib/community-review';
import { communityFunctionFetch } from '../lib/community-transport';
import { isSiteOwnerCandidate } from '../lib/site-admin';
import { createReviewWorkbench } from './review-workbench';

type Session = { session: string; expiresAt: number };
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const statusMessage = (text: string, error = false) => {
  $('#review-message').textContent = text;
  $('#review-message').dataset.error = String(error);
};
const storageKey = community ? communityStorageKey(community.url, 'review') : 'amazingindex-review-disabled';
const reviewFetch = community ? communityFunctionFetch(community) : fetch;
// Fragments are not sent in HTTP requests; remove the credential from the visible URL immediately.
let entryKey = new URLSearchParams(location.hash.slice(1)).get('key') || '';
history.replaceState(null, '', location.pathname);
let session: Session | null = null;
let mode: 'owner' | 'link' = 'link';
let authGeneration = 0;
let renewal: Promise<void> | null = null;

$('#review-exit').append(createElement(LogOut, { width: 18, height: 18 }));
$('#review-refresh').append(createElement(RefreshCw, { width: 18, height: 18 }));

async function sendLink(input: Record<string, unknown>, token = '') {
  if (!community) throw new Error('review_unavailable');
  const response = await reviewFetch(`${community.url}/functions/v1/meet-review`, {
    method: 'POST',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: timeoutSignal(20000),
    headers: {
      'Content-Type': 'application/json',
      apikey: community.key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(input),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'review_unavailable');
  return data;
}

async function ensureLinkSession() {
  if (session && session.expiresAt > Date.now() + 300000) return;
  if (!entryKey) {
    if (session && session.expiresAt > Date.now()) return;
    throw new Error('review_unauthorized');
  }
  if (!renewal) {
    const generation = authGeneration;
    renewal = (async () => {
      const data = await sendLink({ action: 'exchange', key: entryKey });
      if (generation !== authGeneration) throw new Error('review_unauthorized');
      session = { session: data.session, expiresAt: data.expiresAt };
      try { sessionStorage.setItem(storageKey, JSON.stringify(session)); } catch { /* Keep the session in memory. */ }
    })().finally(() => { if (generation === authGeneration) renewal = null; });
  }
  await renewal;
}

const workbench = createReviewWorkbench(
  {
    message: $('#review-message'),
    tabs: [...document.querySelectorAll<HTMLButtonElement>('[data-status]')],
    refresh: $<HTMLButtonElement>('#review-refresh'),
    list: $('#review-list'),
    more: $<HTMLButtonElement>('#review-more'),
    detail: $('#review-detail'),
    confirmDialog: $<HTMLDialogElement>('#review-confirm-dialog'),
    confirmMessage: $('#review-confirm-message'),
  },
  {
    baseUrl: community?.url || 'https://invalid.local',
    mode: () => mode,
    reasonId: 'review-reason',
    request: async <T = Record<string, unknown>>(input: Record<string, unknown>): Promise<T> => {
      if (mode === 'owner') {
        if (!community || !communityClient) throw new Error('review_unavailable');
        return await ownerReviewRequest<T>(community, communityClient, input);
      }
      await ensureLinkSession();
      return await sendLink(input, session!.session) as T;
    },
    onUnauthorized: code => {
      clearAccess();
      if (mode === 'owner') $('#review-login-prompt').hidden = false;
      statusMessage(explainReviewError(new Error(code), mode), true);
    },
  },
);

function clearAccess() {
  session = null;
  entryKey = '';
  renewal = null;
  authGeneration++;
  try { sessionStorage.removeItem(storageKey); } catch { /* Session may be memory-only. */ }
  $('#review-workspace').hidden = true;
  $('#review-exit').hidden = true;
  $('#review-account-link').hidden = true;
  $('#review-session').textContent = '';
  workbench.clear();
}

$('#review-exit').addEventListener('click', () => {
  clearAccess();
  $('#review-login-prompt').hidden = mode !== 'owner';
  statusMessage('已退出审核。');
});

async function tryOwnerAccess(generation: number): Promise<'authorized' | 'not_owner' | 'anonymous'> {
  if (!community || !communityClient) return 'anonymous';
  const { data: { session: authSession }, error: sessionError } = await communityClient.auth.getSession();
  if (generation !== authGeneration) return 'anonymous';
  if (sessionError || !authSession) return 'anonymous';
  if (!isSiteOwnerCandidate(authSession.user)) return 'not_owner';
  const { data: { user }, error: userError } = await communityClient.auth.getUser();
  if (generation !== authGeneration) return 'anonymous';
  if (userError || !isSiteOwnerCandidate(user)) return 'not_owner';
  mode = 'owner';
  const access = await ownerReviewRequest<ReviewAccessResponse>(community, communityClient, { action: 'access' });
  if (generation !== authGeneration) return 'anonymous';
  if (access?.owner !== true) return 'not_owner';
  $('#review-login-prompt').hidden = true;
  $('#review-workspace').hidden = false;
  $('#review-exit').hidden = false;
  $('#review-account-link').hidden = false;
  $('#review-session').textContent = '站主审核权限已验证';
  await workbench.loadList(true);
  return 'authorized';
}

async function init() {
  const generation = authGeneration;
  $('#review-login-prompt').hidden = true;
  try {
    if (!entryKey) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
        if (typeof saved?.session === 'string' && saved.expiresAt > Date.now()) session = saved;
      } catch { /* Require a valid link or owner login. */ }
    }
    if (entryKey || session) {
      mode = 'link';
      await ensureLinkSession();
      if (generation !== authGeneration) return;
      $('#review-workspace').hidden = false;
      $('#review-exit').hidden = false;
      $('#review-session').textContent = '审核权限已验证';
      await workbench.loadList(true);
      return;
    }
    const ownerState = await tryOwnerAccess(generation);
    if (generation !== authGeneration || ownerState === 'authorized') return;
    mode = 'owner';
    $('#review-login-prompt').hidden = false;
    statusMessage(
      ownerState === 'not_owner'
        ? '当前账号没有社区帖审核权限，请使用站主账号登录。'
        : '请使用专属审核链接进入。',
      ownerState === 'not_owner',
    );
  } catch (error) {
    if (generation !== authGeneration) return;
    clearAccess();
    if (mode === 'owner') $('#review-login-prompt').hidden = false;
    statusMessage(explainReviewError(error, mode), true);
  }
}

// Keep an open link-authorized tab usable without making the permanent key persistent.
window.setInterval(() => {
  if (mode !== 'link' || !session) return;
  void ensureLinkSession().catch(error => {
    if ((error as Error).message === 'review_unauthorized' || (session && session.expiresAt <= Date.now())) {
      clearAccess();
      statusMessage('审核授权已结束，请重新打开原来的专属链接。', true);
    }
  });
}, 60000);

window.addEventListener('hashchange', () => {
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  if (!key) return;
  clearAccess();
  entryKey = key;
  history.replaceState(null, '', location.pathname);
  void init();
});

communityClient?.auth.onAuthStateChange(event => {
  if (mode === 'owner' && event === 'SIGNED_OUT') {
    clearAccess();
    $('#review-login-prompt').hidden = false;
    statusMessage('已退出登录，请重新登录站主账号。');
  }
});

void init();
