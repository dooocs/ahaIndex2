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

  function setupCodeCopyButtons(): void {
    if (!app) return;
    const statusToast = document.getElementById('blog-status');
    let toastTimer = 0;

    const showToast = (msg: string) => {
      if (!statusToast) return;
      statusToast.textContent = msg;
      statusToast.hidden = false;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        statusToast.hidden = true;
      }, 2200);
    };

    for (const pre of app.querySelectorAll<HTMLPreElement>('.article-body pre')) {
      const codeEl = pre.querySelector('code');
      const langClass = Array.from(codeEl?.classList ?? []).find((cls) => cls.startsWith('language-'));
      const lang = (langClass ? langClass.slice('language-'.length) : 'code').toUpperCase();

      let btn: HTMLButtonElement;
      const existingShell = pre.parentElement?.classList.contains('code-block-shell')
        ? pre.parentElement
        : null;
      const existingBtn = existingShell?.querySelector<HTMLButtonElement>('.code-copy-btn');

      if (existingShell && existingBtn) {
        if (existingBtn.dataset.copyBound === 'true') continue;
        btn = existingBtn;
      } else {
        const shell = document.createElement('div');
        shell.className = 'code-block-shell';

        const bar = document.createElement('div');
        bar.className = 'code-block-bar';

        const label = document.createElement('span');
        label.className = 'code-block-lang';
        label.textContent = lang;

        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'code-copy-btn';
        btn.textContent = '一键复制';

        bar.append(label, btn);
        pre.replaceWith(shell);
        shell.append(bar, pre);
      }

      btn.dataset.copyBound = 'true';
      let resetTimer = 0;
      btn.addEventListener('click', async () => {
        const raw = (codeEl ?? pre).textContent ?? '';
        let copied = false;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(raw);
            copied = true;
          }
        } catch {
          copied = false;
        }
        if (!copied) {
          const ta = document.createElement('textarea');
          ta.value = raw;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.append(ta);
          ta.select();
          copied = document.execCommand('copy');
          ta.remove();
        }
        if (copied) {
          btn.textContent = '已复制 ✓';
          btn.dataset.copied = 'true';
          showToast(btn.dataset.copyToast || '代码已复制到剪贴板');
          if (resetTimer) clearTimeout(resetTimer);
          resetTimer = window.setTimeout(() => {
            btn.textContent = '一键复制';
            delete btn.dataset.copied;
          }, 2200);
        }
      }, { signal });
    }

    let lastLiveMsg = '';
    const cellTimers = new WeakMap<HTMLButtonElement, number>();

    const copyTextWithFallback = async (raw: string): Promise<boolean> => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(raw);
          return true;
        }
      } catch {
        // Fall through to legacy textarea copy
      }
      const prevFocus = document.activeElement as HTMLElement | null;
      const ta = Object.assign(document.createElement('textarea'), { value: raw });
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
      document.body.append(ta);
      ta.select();
      try {
        return document.execCommand('copy');
      } finally {
        ta.remove();
        prevFocus?.focus?.({ preventScroll: true });
      }
    };

    for (const btn of app.querySelectorAll<HTMLButtonElement>('.article-body .copy-table-btn')) {
      const cell = btn.closest<HTMLElement>('.copy-table-cell');
      const live = cell?.querySelector<HTMLElement>('[role="status"]');
      const actionText = btn.querySelector<HTMLElement>('.copy-table-action-text');

      cell?.addEventListener('pointerleave', () => {
        delete cell.dataset.tipDismissed;
      }, { signal });
      cell?.addEventListener('focusout', () => {
        delete cell.dataset.tipDismissed;
      }, { signal });

      btn.addEventListener('click', async () => {
        const val = btn.dataset.copyValue ?? '';
        const field = btn.dataset.copyLabel ?? '';
        if (!val) return;
        const ok = await copyTextWithFallback(val);
        window.clearTimeout(cellTimers.get(btn));
        delete btn.dataset.copied;
        if (ok) {
          btn.dataset.copied = 'true';
          if (actionText) actionText.textContent = '已复制';
          let msg = `已复制 ${field ? field + '：' : ''}${val}`;
          if (msg === lastLiveMsg) msg += '\u00A0';
          lastLiveMsg = msg;
          if (live) live.textContent = msg;
          showToast(`已复制：${val}`);
          cellTimers.set(btn, window.setTimeout(() => {
            delete btn.dataset.copied;
            if (actionText) actionText.textContent = '复制';
            if (live) live.textContent = '';
          }, 2000));
        }
      }, { signal });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        for (const cell of app.querySelectorAll<HTMLElement>('.copy-table-cell:hover, .copy-table-cell:focus-within')) {
          cell.dataset.tipDismissed = 'true';
        }
      }
    }, { signal });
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

  let commentsCleanup: (() => void) | undefined;

  function setupComments(postId: string, categoryId: string): void {
    const section = frame?.querySelector<HTMLElement>('#blog-comments');
    if (!section || !postId || !categoryId) return;
    const gate = section.querySelector<HTMLElement>('[data-comments-gate]');
    const trigger = section.querySelector<HTMLButtonElement>('[data-load-comments]');
    const fallback = section.querySelector<HTMLElement>('[data-comments-fallback]');
    const container = section.querySelector<HTMLElement>('.giscus');
    section.hidden = false;

    let loaded = false;
    let ready = false;
    let timeoutId = 0;

    const showFallback = () => {
      if (ready || signal.aborted) return;
      if (container) container.hidden = true;
      if (gate) gate.hidden = false;
      if (trigger) {
        trigger.disabled = false;
        trigger.textContent = '重新加载评论';
      }
      if (fallback) fallback.hidden = false;
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://giscus.app') return;
      const payload = event.data?.giscus;
      if (!payload || typeof payload !== 'object') return;
      if (typeof payload.error === 'string' && payload.error.trim()) {
        window.clearTimeout(timeoutId);
        showFallback();
        return;
      }
      if ('discussion' in payload || 'resizeHeight' in payload) {
        ready = true;
        window.clearTimeout(timeoutId);
        if (gate) gate.hidden = true;
        if (fallback) fallback.hidden = true;
        if (container) container.hidden = false;
      }
    };

    const mountGiscus = () => {
      if (loaded && !fallback?.hidden) {
        // Allow retry when previous load hit network error or timeout.
        loaded = false;
      }
      if (loaded) return;
      loaded = true;
      ready = false;
      if (fallback) fallback.hidden = true;
      if (trigger) {
        trigger.disabled = true;
        trigger.textContent = '正在加载评论…';
      }
      container?.replaceChildren();
      if (container) container.hidden = false;
      section.querySelector('script[data-giscus-loader]')?.remove();

      const script = document.createElement('script');
      script.src = 'https://giscus.app/client.js';
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.dataset.giscusLoader = 'true';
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
        loading: 'lazy',
      });
      script.addEventListener('error', () => {
        window.clearTimeout(timeoutId);
        showFallback();
      }, { once: true, signal });
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(showFallback, 10000);
      section.append(script);
    };

    addEventListener('message', onMessage);
    commentsCleanup = () => {
      window.clearTimeout(timeoutId);
      removeEventListener('message', onMessage);
    };

    if (trigger) {
      trigger.addEventListener('click', mountGiscus, { signal });
      // Auto-expand when returning from GitHub OAuth backlink (#blog-comments).
      if (location.hash === '#blog-comments') {
        mountGiscus();
      }
    } else {
      mountGiscus();
    }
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
    setupCodeCopyButtons();
    hydrateBookmarks(app);
    setupTocInteractions();
    const postId = app.dataset.postId || '';
    const categoryId = app.dataset.giscusCategory || '';
    if (postId && categoryId) setupComments(postId, categoryId);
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
    commentsCleanup?.();
    authListener?.data.subscription.unsubscribe();
  }, { once: true, signal });
}

document.addEventListener('astro:page-load', mountBlogReader);
mountBlogReader();
