// Lightweight client enhancement for static SSG blog pages (/blog and /blog/<YYYY>/<slug>).
// Keeps Tiptap, ProseMirror, and Excalidraw completely out of public reader bundles.
import { blogAuth, blogRequest } from '../lib/blog-api.ts';
import { isSiteOwnerCandidate } from '../lib/site-admin.ts';
import { hydrateBookmarks } from './blog-bookmark-view.ts';

const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function escapeHtml(value = ''): string {
  return String(value).replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] as string
  ));
}

function formatDate(value: string | null | undefined): string {
  return value ? dateFormat.format(new Date(value)).replaceAll('/', '.') : '';
}

function mountBlogReader(): void {
  const app = document.getElementById('blog-app');
  const frame = app?.closest<HTMLElement>('[data-blog-view]');
  if (!app || !frame || app.dataset.mounted) return;
  const view = frame.dataset.blogView;
  if (view !== 'list' && view !== 'post') return;
  app.dataset.mounted = 'true';

  const lifetime = new AbortController();
  const { signal } = lifetime;
  const ownerRequests = new AbortController();
  signal.addEventListener('abort', () => ownerRequests.abort(), { once: true });
  const ownerSignal = ownerRequests.signal;
  let ownerId: string | undefined;
  let authGeneration = 0;
  let tocCleanup: (() => void) | undefined;

  function renderOwnerListActions(drafts: Array<{ id: string; updatedAt?: string; draft?: { title?: string } }> = []): void {
    const slot = app?.querySelector<HTMLElement>('#blog-owner-actions');
    if (!slot) return;
    slot.innerHTML = ownerId ? `
      ${drafts.length ? `
        <details class="popover">
          <summary class="button quiet">草稿 <span>${drafts.length}</span></summary>
          <div class="popover-content draft-menu">
            ${drafts.map((record) => `
              <a href="/blog/edit?id=${encodeURIComponent(record.id)}" data-astro-reload>
                <strong>${escapeHtml(record.draft?.title || '未命名草稿')}</strong>
                <small>${formatDate(record.updatedAt)}</small>
              </a>`).join('')}
          </div>
        </details>` : ''}
      <a href="/blog/edit" data-astro-reload class="button compose-action"><span>写文章</span></a>` : '';
  }

  function renderOwnerPostAction(postId: string): void {
    const toolbar = app?.querySelector<HTMLElement>('.reader-toolbar');
    if (!toolbar) return;
    toolbar.querySelector('a[href^="/blog/edit"]')?.remove();
    if (!ownerId || !postId) return;
    const link = document.createElement('a');
    link.href = '/blog/edit?id=' + encodeURIComponent(postId);
    link.className = 'button quiet';
    link.dataset.astroReload = '';
    link.textContent = '编辑文章';
    toolbar.append(link);
  }

  function setupListInteractions(): void {
    const stories = app?.querySelector<HTMLElement>('#blog-stories');
    const filters = frame?.querySelector<HTMLElement>('#blog-tags');
    const select = frame?.querySelector<HTMLSelectElement>('#blog-tag-select');
    const resultCount = app?.querySelector<HTMLElement>('#blog-result-count');
    if (!stories) return;

    for (const img of stories.querySelectorAll<HTMLImageElement>('.story-thumb img')) {
      const handleCoverError = () => {
        const row = img.closest('li');
        img.closest('.story-thumb')?.remove();
        row?.classList.remove('has-cover');
      };
      if (img.loading !== 'lazy' && img.complete && img.naturalWidth === 0) handleCoverError();
      else img.addEventListener('error', handleCoverError, { once: true, signal });
    }

    const rows = Array.from(stories.querySelectorAll<HTMLLIElement>('.story-list > li'));
    const buttons = Array.from(filters?.querySelectorAll<HTMLButtonElement>('button[data-filter]') ?? []);
    if (!rows.length || !buttons.length) return;

    const rowTags = rows.map((row) => {
      try {
        const parsed = JSON.parse(row.dataset.tags || '[]');
        return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
      } catch {
        return [];
      }
    });

    function filterBy(tag: string): void {
      if (select) select.value = tag;
      let visible = 0;
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String((button.dataset.filter || '') === tag));
      }
      rows.forEach((row, index) => {
        const hidden = Boolean(tag) && !rowTags[index].includes(tag);
        row.hidden = hidden;
        if (!hidden) visible++;
      });
      if (resultCount) {
        resultCount.textContent = `${tag || '全部文章'}，共 ${visible} 篇`;
      }
    }

    for (const button of buttons) {
      button.addEventListener('click', () => filterBy(button.dataset.filter || ''), { signal });
    }
    select?.addEventListener('change', () => filterBy(select.value), { signal });
  }

  function setupStaticMediaFallbacks(): void {
    if (!app) return;
    for (const media of app.querySelectorAll<HTMLImageElement | HTMLVideoElement>('.article-body figure :is(img, video)')) {
      const replaceWithFallback = () => {
        if (!media.isConnected) return;
        const fallback = document.createElement('p');
        fallback.className = 'media-error';
        fallback.textContent = '浏览器无法预览这个文件。';
        media.replaceWith(fallback);
      };
      if (media instanceof HTMLImageElement && media.loading !== 'lazy' && media.complete && media.naturalWidth === 0) {
        replaceWithFallback();
      } else {
        media.addEventListener('error', replaceWithFallback, { once: true, signal });
      }
    }
  }

  function setupTocInteractions(): void {
    const body = app?.querySelector<HTMLElement>('.article-body');
    const desktopLinks = Array.from(frame?.querySelectorAll<HTMLAnchorElement>('#blog-toc .blog-toc-list a[href^="#"]') ?? []);
    const mobileDetails = app?.querySelector<HTMLDetailsElement>('.blog-toc-mobile');
    const mobileCurrent = mobileDetails?.querySelector<HTMLElement>('.blog-toc-current');
    const mobileLinks = Array.from(mobileDetails?.querySelectorAll<HTMLAnchorElement>('.blog-toc-list a[href^="#"]') ?? []);
    const allLinks = [...desktopLinks, ...mobileLinks];
    if (!body || !allLinks.length) return;

    const itemMap = new Map<string, { id: string; heading: HTMLElement; text: string; links: HTMLAnchorElement[] }>();
    for (const link of allLinks) {
      const id = link.getAttribute('href')?.slice(1) || '';
      if (!id) continue;
      const heading = document.getElementById(id);
      if (!heading || !body.contains(heading)) continue;
      let entry = itemMap.get(id);
      if (!entry) {
        entry = { id, heading, text: heading.textContent?.trim() || link.textContent?.trim() || '', links: [] };
        itemMap.set(id, entry);
      }
      entry.links.push(link);
      const isMobile = Boolean(mobileDetails?.contains(link));
      link.addEventListener('click', (event) => {
        event.preventDefault();
        if (isMobile && mobileDetails) mobileDetails.open = false;
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(history.state, '', '#' + id);
      }, { signal });
    }

    const items = [...itemMap.values()];
    if (!items.length) return;

    let activeId = items[0].id;
    const setActive = (nextId: string) => {
      if (nextId === activeId && mobileCurrent?.textContent) return;
      activeId = nextId;
      const activeItem = items.find((item) => item.id === activeId);
      if (mobileCurrent && activeItem) mobileCurrent.textContent = activeItem.text;
      for (const item of items) {
        for (const link of item.links) {
          if (item.id === activeId) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        }
      }
    };
    setActive(activeId);

    let frameId = 0;
    const syncActive = () => {
      frameId = 0;
      const line = innerHeight * 0.25;
      let current = items[0];
      for (const item of items) {
        if (item.heading.getBoundingClientRect().top <= line) current = item;
        else break;
      }
      setActive(current.id);
    };
    const onScroll = () => {
      if (!frameId) frameId = requestAnimationFrame(syncActive);
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    syncActive();
    tocCleanup = () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }

  function mountComments(postId: string, categoryId: string): void {
    const section = frame?.querySelector<HTMLElement>('#blog-comments');
    if (!section || !postId || !categoryId) return;
    const container = section.querySelector<HTMLElement>('.giscus');
    container?.replaceChildren();
    section.querySelector('script')?.remove();
    section.hidden = false;
    const script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.crossOrigin = 'anonymous';
    script.async = true;
    Object.assign(script.dataset, {
      repo: 'dooocs/ahaIndex2',
      repoId: 'R_kgDOR_pnTA',
      category: '博客评论',
      categoryId,
      mapping: 'specific',
      term: 'blog:' + postId,
      strict: '1',
      reactionsEnabled: '0',
      inputPosition: 'top',
      theme: 'light',
      lang: 'zh-CN',
      loading: 'eager',
    });
    section.append(script);
  }

  async function checkOwnerAccess(): Promise<void> {
    const generation = authGeneration;
    const identity = await blogAuth?.getUser();
    const user = identity?.data.user;
    if (!user || !isSiteOwnerCandidate(user) || signal.aborted || generation !== authGeneration) return;
    const { owner } = await blogRequest({ action: 'access' }, ownerSignal, true);
    if (!owner || signal.aborted || generation !== authGeneration) return;
    ownerId = user.id;

    if (view === 'list') {
      const checkedOwner = ownerId;
      const drafts = await blogRequest({ action: 'drafts' }, ownerSignal, true).catch(() => []);
      if (!signal.aborted && checkedOwner === ownerId && Array.isArray(drafts)) {
        renderOwnerListActions(drafts);
      }
    } else if (view === 'post' && app?.dataset.postSource !== 'editorial') {
      renderOwnerPostAction(app?.dataset.postId || '');
    }
  }

  if (view === 'list') {
    setupListInteractions();
  } else {
    setupStaticMediaFallbacks();
    hydrateBookmarks(app);
    setupTocInteractions();
    const postId = app.dataset.postId || '';
    const categoryId = app.dataset.giscusCategory || '';
    if (postId && categoryId) mountComments(postId, categoryId);
  }

  void checkOwnerAccess().catch(() => {});

  const authListener = blogAuth?.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return;
    if (isSiteOwnerCandidate(session?.user) && (!ownerId || session?.user?.id === ownerId)) return;
    authGeneration++;
    if (!ownerId) return;
    ownerRequests.abort();
    ownerId = undefined;
    if (view === 'list') renderOwnerListActions();
    else renderOwnerPostAction('');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const disclosure = (event.target as Element | null)?.closest?.('details[open]') as HTMLDetailsElement | null;
      if (disclosure) {
        disclosure.open = false;
        disclosure.querySelector('summary')?.focus();
      }
    }
  }, { signal });

  document.addEventListener('click', (event) => {
    for (const disclosure of app.querySelectorAll<HTMLDetailsElement>('details[open]')) {
      if (!disclosure.contains(event.target as Node)) disclosure.open = false;
    }
  }, { signal });

  document.addEventListener('astro:before-swap', () => {
    lifetime.abort();
    tocCleanup?.();
    authListener?.data.subscription.unsubscribe();
  }, { once: true, signal });
}

document.addEventListener('astro:page-load', mountBlogReader);
mountBlogReader();
