import { communityClient } from '../lib/community-client';
import { community } from '../lib/community-config';
import { ownerReviewRequest, type ReviewAccessResponse } from '../lib/community-review';
import { isSiteOwnerCandidate } from '../lib/site-admin';
import { createReviewWorkbench } from './review-workbench';

let cleanup = () => {};
let activeSection: HTMLElement | null = null;

function init() {
  const section = document.querySelector<HTMLElement>('[data-owner-review]');
  const template = document.querySelector<HTMLTemplateElement>('#account-review-template');
  const client = communityClient;
  const config = community;
  if (!section || !template || section === activeSection || !client || !config) return;
  cleanup();
  activeSection = section;

  const controller = new AbortController();
  let disposed = false;
  let authorized = false;
  let authorizedUserId: string | null = null;
  let generation = 0;
  let mounted: { dispose: () => void } | null = null;

  function hide() {
    authorized = false;
    authorizedUserId = null;
    mounted?.dispose();
    mounted = null;
    section!.hidden = true;
    section!.replaceChildren();
  }

  function mount(pendingCount: number) {
    mounted?.dispose();
    section!.replaceChildren(template!.content.cloneNode(true));

    const panel = section!.querySelector<HTMLDetailsElement>('#account-review-panel')!;
    const badge = section!.querySelector<HTMLElement>('#account-review-badge')!;
    const message = section!.querySelector<HTMLElement>('#account-review-message')!;
    const tabs = [...section!.querySelectorAll<HTMLButtonElement>('[data-review-status]')];
    const refresh = section!.querySelector<HTMLButtonElement>('#account-review-refresh')!;
    const list = section!.querySelector<HTMLElement>('#account-review-list')!;
    const more = section!.querySelector<HTMLButtonElement>('#account-review-more')!;
    const detail = section!.querySelector<HTMLElement>('#account-review-detail')!;
    const confirmDialog = section!.querySelector<HTMLDialogElement>('#account-review-confirm')!;
    const confirmMessage = section!.querySelector<HTMLElement>('#account-review-confirm-message')!;

    const panelController = new AbortController();
    let loaded = false;

    const updateBadge = (count: number) => {
      badge.textContent = count > 0 ? `${count} 条待审核` : '暂无待审核';
      badge.dataset.pending = String(count > 0);
    };
    updateBadge(pendingCount);

    const workbench = createReviewWorkbench(
      { message, tabs, refresh, list, more, detail, confirmDialog, confirmMessage },
      {
        baseUrl: config!.url,
        mode: 'owner',
        reasonId: 'account-review-reason',
        request: input => ownerReviewRequest(config!, client!, input, panelController.signal),
        onCountsChange: counts => updateBadge(counts.pending),
        onUnauthorized: () => hide(),
      },
    );

    panel.addEventListener('toggle', () => {
      if (!authorized || !panel.open || loaded) return;
      loaded = true;
      void workbench.loadList(true);
    }, { signal: panelController.signal });

    mounted = {
      dispose() {
        panelController.abort();
        workbench.dispose();
      },
    };

    section!.hidden = false;
    const wantsReview = new URLSearchParams(location.search).get('section') === 'review';
    if (pendingCount > 0 || wantsReview) {
      panel.open = true;
      loaded = true;
      void workbench.loadList(true);
      if (wantsReview && !disposed) section!.scrollIntoView({ block: 'start' });
    }
  }

  async function checkAccess() {
    const current = ++generation;
    hide();
    try {
      const { data: { user }, error } = await client!.auth.getUser();
      if (error || !isSiteOwnerCandidate(user) || disposed || current !== generation) return;
      const access = await ownerReviewRequest<ReviewAccessResponse>(
        config!,
        client!,
        { action: 'access' },
        controller.signal,
      );
      if (disposed || current !== generation || access?.owner !== true) return;
      authorized = true;
      authorizedUserId = user!.id;
      mount(Number(access.pendingCount) || 0);
    } catch {
      if (!disposed && current === generation) hide();
    }
  }

  const { data: listener } = client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      generation++;
      hide();
    } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
      if (authorized && authorizedUserId && session?.user?.id === authorizedUserId && isSiteOwnerCandidate(session.user)) return;
      queueMicrotask(() => { void checkAccess(); });
    }
  });

  cleanup = () => {
    disposed = true;
    generation++;
    controller.abort();
    listener.subscription.unsubscribe();
    hide();
    activeSection = null;
  };

  void checkAccess();
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => cleanup());
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    cleanup();
    init();
  }
});
init();
