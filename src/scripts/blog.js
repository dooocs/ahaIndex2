import { Editor, generateHTML } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {
  BlogBookmark,
  bookmarkLimitFor,
  createBookmarkDialog,
  hydrateBookmarks,
  registerBookmarkEditor,
} from './blog-bookmark.ts';
import { BlogDiagram, DEFAULT_DIAGRAM_ENGINE, hydrateDiagrams } from './blog-diagram/index.ts';
import { assets, BlogMedia, clearAssets, hydrateMedia, registerFiles, transferFiles } from './blog-media.js';
import { blogAuth, blogRequest, uploadBlogMedia } from '../lib/blog-api.ts';
import {
  BLOG_BOOKMARK_LIMIT, BLOG_DIAGRAM_LIMIT, BLOG_MEDIA_LIMIT, BLOG_REQUEST_LIMIT,
  blogBookmarkCount, blogDiagramCount, blogId, blogMediaIds, normalizeBookmarkUrl,
} from '../lib/blog-content.ts';
import { isSiteOwnerCandidate } from '../lib/site-admin.ts';

const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    link: { openOnClick: false, defaultProtocol: 'https' },
  }),
  BlogMedia,
  BlogDiagram,
  BlogBookmark,
];

const paragraph = (text) => ({
  type: 'paragraph',
  ...(text ? { content: [{ type: 'text', text }] } : {}),
});
const documentWith = (...content) => ({ type: 'doc', content });
const mediaNode = (mediaId, width = 80) => ({
  type: 'blogMedia',
  attrs: { mediaId, width, alt: assets.get(mediaId)?.name ?? '' },
});

function mountBlog() {
  const app = document.getElementById('blog-app');
  if (!app || app.dataset.mounted) return;
  app.dataset.mounted = 'true';

  const frame = app.closest('[data-blog-view]');
  const status = document.getElementById('blog-status');
  const preview = document.getElementById('blog-preview');
  const previewBody = document.getElementById('blog-preview-body');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const ownerRequests = new AbortController();
  const ownerSignal = AbortSignal.any([signal, ownerRequests.signal]);
  const request = (body, owner = false) => blogRequest(body, owner ? ownerSignal : signal, owner);
  const working = new Map();
  const records = new Map();
  let ownerId;
  let authGeneration = 0;
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const shortTime = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  let editor;
  let bookmarkDialog;
  let tocObserver;
  let saveDraft;
  let statusTimer;

  const tagTones = new Map([
    ['随笔', 'notes'],
    ['项目', 'project'],
    ['AI', 'ai'],
    ['清单', 'curated'],
    ['藏宝图', 'curated'],
  ]);

  function e(value = '') {
    return String(value).replace(/[&<>"']/g, (character) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
    ));
  }

  function notify(message, error = false) {
    clearTimeout(statusTimer);
    status.textContent = message;
    status.classList.toggle('is-error', error);
    status.hidden = false;
    statusTimer = setTimeout(() => { status.hidden = true; }, 5200);
  }

  function date(value) {
    return value ? dateFormat.format(new Date(value)).replaceAll('/', '.') : '';
  }

  function hasDistinctUpdateDate(publishedAt, publishedUpdatedAt) {
    if (!publishedAt || !publishedUpdatedAt) return false;
    return Date.parse(publishedUpdatedAt) > Date.parse(publishedAt)
      && date(publishedUpdatedAt) !== date(publishedAt);
  }

  function handleFocus(element) {
    requestAnimationFrame(() => element?.focus({ preventScroll: true }));
  }

  function listPage(result) {
    const stories = app.querySelector('#blog-stories');
    const filters = frame.querySelector('#blog-tags');
    const select = frame.querySelector('#blog-tag-select');
    const posts = (result ?? []).filter((record) => record.published)
      .sort((a, b) => Date.parse(b.publishedUpdatedAt ?? b.publishedAt) - Date.parse(a.publishedUpdatedAt ?? a.publishedAt));
    if (!posts.length) {
      stories.innerHTML = `<p class="empty-state" role="status">${result ? '这里还没有已发布的文章。' : '文章暂时无法加载，请稍后刷新。'}</p>`;
      filters.textContent = result ? '暂无标签。' : '标签暂时无法加载。';
      return;
    }

    const counts = new Map();
    for (const { published } of posts) {
      for (const tag of published.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    const tags = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    if (tags.length) {
      for (const tag of ['', ...tags]) {
        const label = tag || '全部文章';
        const count = tag ? counts.get(tag) : posts.length;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.filter = tag;
        button.innerHTML = `<span>${e(label)}</span><span class="tag-count">${count}<span class="sr-only"> 篇文章</span></span>`;
        button.addEventListener('click', () => filterBy(tag));
        filters.append(button);
        select.add(new Option(`${label}（${count}）`, tag));
      }
      select.closest('label').hidden = false;
      select.addEventListener('change', () => filterBy(select.value));
    } else {
      filters.textContent = '暂无标签。';
    }

    stories.innerHTML = `<ul class="story-list" aria-label="文章列表">
      ${posts.map((record) => {
        const coverUrl = typeof record.cover?.url === 'string' && /^https?:\/\//i.test(record.cover.url)
          ? record.cover.url : '';
        return `
        <li${coverUrl ? ' class="has-cover"' : ''}>
          <div class="story-meta">
            <time datetime="${e(record.publishedAt)}">${date(record.publishedAt)}</time>
            ${hasDistinctUpdateDate(record.publishedAt, record.publishedUpdatedAt)
              ? `<span class="story-updated">更新于 <time datetime="${e(record.publishedUpdatedAt)}">${date(record.publishedUpdatedAt)}</time></span>`
              : ''}
            ${record.published.tags.map((tag) =>
              `<span class="story-tag" data-tone="${tagTones.get(tag) ?? 'neutral'}">${e(tag)}</span>`).join('')}
          </div>
          <div class="story-copy">
            <h2><a href="/blog/post?id=${encodeURIComponent(record.id)}" data-astro-reload>${e(record.published.title)}</a></h2>
            ${record.published.summary ? `<p>${e(record.published.summary)}</p>` : ''}
          </div>
          ${coverUrl ? `
            <div class="story-thumb" aria-hidden="true">
              <img src="${e(coverUrl)}" alt="" loading="lazy" decoding="async">
            </div>` : ''}
        </li>`;
      }).join('')}
    </ul>`;
    for (const img of stories.querySelectorAll('.story-thumb img')) {
      img.addEventListener('error', () => {
        const row = img.closest('li');
        img.closest('.story-thumb')?.remove();
        row?.classList.remove('has-cover');
      }, { once: true });
    }
    const rows = stories.querySelectorAll('li');
    const buttons = filters.querySelectorAll('button');
    function filterBy(tag) {
      select.value = tag;
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === tag));
      rows.forEach((row, index) => {
        row.hidden = Boolean(tag) && !posts[index].published.tags.includes(tag);
      });
      app.querySelector('#blog-result-count').textContent = `${tag || '全部文章'}，共 ${tag ? counts.get(tag) : posts.length} 篇`;
    }
    filterBy('');
  }

  function listOwnerActions(drafts = []) {
    app.querySelector('#blog-owner-actions').innerHTML = ownerId ? `
      ${drafts.length ? `
        <details class="popover">
          <summary class="button quiet">草稿 <span>${drafts.length}</span></summary>
          <div class="popover-content draft-menu">
            ${drafts.map((record) => `
              <a href="/blog/edit?id=${encodeURIComponent(record.id)}" data-astro-reload>
                <strong>${e(record.draft.title || '未命名草稿')}</strong>
                <small>${date(record.updatedAt)}</small>
              </a>`).join('')}
          </div>
        </details>` : ''}
      <a href="/blog/edit" data-astro-reload class="button compose-action"><span>写文章</span></a>` : '';
  }

  function articleMarkup(version, publishedAt, publishedUpdatedAt) {
    return `
      <article>
        <header class="article-header">
          <div class="preview-article-meta">
            ${publishedAt ? `<time datetime="${e(publishedAt)}">${date(publishedAt)}</time>` : ''}
            ${hasDistinctUpdateDate(publishedAt, publishedUpdatedAt)
              ? `<span class="article-updated-badge">更新于 <time datetime="${e(publishedUpdatedAt)}">${date(publishedUpdatedAt)}</time></span>`
              : ''}
            ${version.tags.length ? `<span>${e(version.tags.join(' · '))}</span>` : ''}
          </div>
          <h1>${e(version.title || '未命名草稿')}</h1>
          ${version.summary ? `<p>${e(version.summary)}</p>` : ''}
        </header>
        <div class="article-body">${generateHTML(version.doc, extensions)}</div>
      </article>`;
  }

  function buildArticleToc() {
    tocObserver?.disconnect();
    tocObserver = undefined;
    const desktopToc = frame.querySelector('#blog-toc');
    const desktopList = desktopToc?.querySelector('.blog-toc-list');
    if (desktopToc) desktopToc.hidden = true;
    desktopList?.replaceChildren();

    const body = app.querySelector('.article-body');
    const header = app.querySelector('.article-header');
    if (!body || !header) return;

    const h2s = Array.from(body.querySelectorAll('h2')).filter((heading) => heading.textContent?.trim());
    if (h2s.length < 2) return;

    const allHeadings = Array.from(body.querySelectorAll('h2, h3')).filter((heading) => heading.textContent?.trim());
    const includeH3 = h2s.length <= 4 && allHeadings.length <= 16;
    const headings = includeH3 ? allHeadings : h2s;

    const items = headings.map((heading, index) => {
      const id = `section-${index + 1}`;
      heading.id = id;
      return {
        id,
        heading,
        level: heading.tagName === 'H3' ? 3 : 2,
        text: heading.textContent.trim(),
      };
    });

    const linkMap = new Map();
    const fillList = (list, closeMobile) => {
      for (const item of items) {
        const li = document.createElement('li');
        li.dataset.level = String(item.level);
        const link = document.createElement('a');
        link.href = '#' + item.id;
        link.textContent = item.text;
        link.addEventListener('click', (event) => {
          event.preventDefault();
          // Close the mobile list first: it no longer shifts the page, but the
          // target position should be measured with the bar collapsed.
          if (closeMobile) closeMobile();
          item.heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
          history.replaceState(history.state, '', '#' + item.id);
        });
        li.append(link);
        list.append(li);
        const existing = linkMap.get(item.id) ?? [];
        existing.push(link);
        linkMap.set(item.id, existing);
      }
    };

    if (desktopToc && desktopList) {
      fillList(desktopList);
      desktopToc.hidden = false;
    }

    const mobileDetails = document.createElement('details');
    mobileDetails.className = 'blog-toc-mobile';
    const summaryEl = document.createElement('summary');
    const summaryLabel = document.createElement('span');
    summaryLabel.className = 'blog-toc-label';
    summaryLabel.textContent = `目录（${items.length}）`;
    // The pinned bar names the section being read.
    const summaryCurrent = document.createElement('span');
    summaryCurrent.className = 'blog-toc-current';
    summaryEl.append(summaryLabel, summaryCurrent);
    const mobileList = document.createElement('ol');
    mobileList.className = 'blog-toc-list';
    fillList(mobileList, () => { mobileDetails.open = false; });
    mobileDetails.append(summaryEl, mobileList);
    header.insertAdjacentElement('afterend', mobileDetails);

    let activeId = items[0].id;
    const setActive = (nextId) => {
      if (nextId === activeId && summaryCurrent.textContent) return;
      activeId = nextId;
      summaryCurrent.textContent = items.find((item) => item.id === activeId)?.text ?? '';
      for (const [id, links] of linkMap.entries()) {
        for (const link of links) {
          if (id === activeId) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        }
      }
    };
    setActive(activeId);

    // The active section is the last heading above a reading line a quarter of
    // the way down the window. Measured on scroll (not with an observer) so a
    // fast scroll that skips over a heading still lands on the right section.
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
    const onScroll = () => { if (!frameId) frameId = requestAnimationFrame(syncActive); };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    syncActive();
    tocObserver = {
      disconnect() {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
        if (frameId) cancelAnimationFrame(frameId);
      },
    };
  }

  function articlePage(id) {
    const record = records.get(id);
    const side = frame.querySelector('.blog-post-side');
    if (!record?.published) {
      tocObserver?.disconnect();
      const toc = frame.querySelector('#blog-toc');
      if (toc) toc.hidden = true;
      if (side) side.hidden = true;
      document.title = '文章未找到 | 向上研究所';
      app.className = 'list-page';
      app.innerHTML = '<p class="empty-state">没有找到已发布的文章。</p><a class="button" href="/blog" data-astro-reload>返回列表</a>';
      return;
    }
    if (side) side.hidden = false;
    document.title = `${record.published.title} | 向上研究所`;
    app.className = 'reader-page';
    app.innerHTML = `
      <div class="reader-toolbar">
        <a class="text-link" href="/blog" data-astro-reload>返回列表</a>
      </div>
      ${articleMarkup(record.published, record.publishedAt, record.publishedUpdatedAt)}
    `;
    hydrateMedia(app);
    hydrateDiagrams(app);
    hydrateBookmarks(app);
    buildArticleToc();
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = new URL('/blog/post?id=' + id, canonical.href).href;
    if (app.dataset.giscusCategory) showComments(id);
  }

  function showComments(id) {
    let section = frame.querySelector('#blog-comments');
    if (!section) {
      section = document.createElement('section');
      section.id = 'blog-comments';
      section.className = 'blog-comments';
      section.setAttribute('aria-label', '评论');
      section.innerHTML = '<h2 class="blog-section-title">评论</h2><div class="giscus"></div>';
      app.append(section);
    }
    const container = section.querySelector('.giscus');
    container?.replaceChildren();
    section.querySelector('script')?.remove();
    section.hidden = false;
    const script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.crossOrigin = 'anonymous';
    script.async = true;
    Object.assign(script.dataset, {
      repo: 'dooocs/ahaIndex2', repoId: 'R_kgDOR_pnTA',
      category: '博客评论', categoryId: app.dataset.giscusCategory, mapping: 'specific',
      term: 'blog:' + id, strict: '1', reactionsEnabled: '0', inputPosition: 'top',
      theme: 'light', lang: 'zh-CN', loading: 'eager',
    });
    section.append(script);
  }

  function showPreview(version, publishedAt, publishedUpdatedAt) {
    previewBody.innerHTML = articleMarkup(version, publishedAt, publishedUpdatedAt);
    hydrateMedia(previewBody);
    hydrateDiagrams(previewBody);
    hydrateBookmarks(previewBody);
    preview.showModal();
    preview.scrollTop = 0;
  }

  function editorPage(id) {
    const record = records.get(id);
    const version = working.get(id) ?? record?.draft ?? record?.published ?? {
      title: '', summary: '', tags: [], doc: documentWith(paragraph()),
    };
    const tags = [...version.tags];
    document.title = '写文章 | 向上研究所';
    app.className = 'editor-page';
    app.innerHTML = `
      <div class="editor-top">
        <div class="editor-heading">
          <a class="text-link" href="/blog" data-astro-reload>博客</a>
          <h1>${record?.published ? '编辑文章' : '写文章'}</h1>
        </div>
        <div class="editor-actions">
          <span id="save-state" class="save-state" role="status">${working.has(id) ? '有未保存的更改' : record?.draft ? `已保存 ${shortTime.format(new Date(record.updatedAt))}` : ''}</span>
          <button type="button" class="button quiet" id="preview-post">预览</button>
          <button type="button" class="button" id="save-draft">存草稿</button>
          <button type="button" class="button primary" id="publish-post">发布</button>
        </div>
      </div>
      <div class="editor-layout">
        <section class="editor-main" aria-label="写作区域">
          <label class="visually-hidden" for="post-title">文章标题</label>
          <input type="text" id="post-title" class="title-input" placeholder="输入文章标题" maxlength="160" value="${e(version.title)}">
          <div class="editor-tools" role="group" aria-label="正文格式和媒体">
            <select id="block-format" aria-label="段落样式">
              <option value="p">正文</option><option value="h2">二级标题</option><option value="h3">三级标题</option>
            </select>
            <div class="format-tools">
              <button type="button" data-command="bold" aria-label="粗体" title="粗体" class="bold-tool">B</button>
              <button type="button" data-command="italic" aria-label="斜体" title="斜体" class="italic-tool">I</button>
              <button type="button" data-command="bulletList" title="项目列表">列表</button>
              <button type="button" data-command="blockquote" title="引用">引用</button>
              <button type="button" data-command="codeBlock" title="代码块">代码</button>
              <button type="button" data-command="link" title="插入或编辑链接">链接</button>
              <button type="button" id="insert-hr" title="插入分割线">分割线</button>
            </div>
            <div class="media-tools">
              <button type="button" id="insert-bookmark">插入网站</button>
              <button type="button" id="insert-diagram">插入画板</button>
              <button type="button" id="choose-media">插入媒体</button>
            </div>
            <input type="file" id="media-picker" accept=".png,.jpg,.jpeg,.gif,.webp,.avif,.mp4,.webm,.mov,image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm" multiple hidden>
          </div>
          <div id="editor-canvas" class="editor-canvas">
            <div id="editor"></div>
          </div>
        </section>
        <aside class="editor-side" aria-label="文章设置">
          <h2>文章设置</h2>
          <div class="field">
            <label for="post-summary">摘要</label>
            <textarea id="post-summary" rows="3" maxlength="500" placeholder="显示在博客列表中">${e(version.summary)}</textarea>
          </div>
          <div class="field">
            <label for="post-tags">标签</label>
            <div class="selected-tags" id="selected-tags"></div>
            <div class="tag-entry">
              <input type="text" id="post-tags" placeholder="输入标签">
              <button type="button" class="button" id="add-tag">添加</button>
            </div>
          </div>
        </aside>
      </div>
    `;

    const title = app.querySelector('#post-title');
    const summary = app.querySelector('#post-summary');
    const tagInput = app.querySelector('#post-tags');
    const savedStatus = app.querySelector('#save-state');
    const selectedTags = app.querySelector('#selected-tags');
    const canvas = app.querySelector('#editor-canvas');
    const filePicker = app.querySelector('#media-picker');
    const format = app.querySelector('#block-format');
    const draftButton = app.querySelector('#save-draft');
    const publishButton = app.querySelector('#publish-post');
    const buttons = Array.from(app.querySelectorAll('[data-command]'));
    let busy = false;

    function currentVersion() {
      return {
        title: title.value.trim(),
        summary: summary.value.trim(),
        tags: [...tags],
        doc: editor.getJSON(),
      };
    }

    function showDirty() {
      working.set(id, currentVersion());
      savedStatus.textContent = '有未保存的更改';
    }

    function insert(ids, position) {
      if (!ids.length) return;
      const nodes = ids.map((mediaId) => mediaNode(mediaId));
      const range = position ?? { from: editor.state.selection.from, to: editor.state.selection.to };
      editor.chain().focus().insertContentAt(range, nodes).run();
    }

    function insertFiles(files, position) {
      const { accepted, rejected } = registerFiles(files);
      insert(accepted, position);
      if (rejected.length) notify('无法插入 ' + rejected.join('、') + '。图片最大 10 MB，视频最大 50 MB。', true);
    }

    function refreshToolbar() {
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(editor.isActive(button.dataset.command)));
      }
      format.value = editor.isActive('heading', { level: 2 }) ? 'h2' : editor.isActive('heading', { level: 3 }) ? 'h3' : 'p';
    }

    editor = new Editor({
      element: app.querySelector('#editor'),
      extensions,
      content: version.doc,
      editorProps: {
        attributes: {
          'aria-label': '文章正文',
          role: 'textbox',
          'aria-multiline': 'true',
        },
        handlePaste(_view, event) {
          const files = transferFiles(event.clipboardData);
          if (!files.length) return false;
          event.preventDefault();
          insertFiles(files);
          return true;
        },
        handleDrop(view, event) {
          const files = transferFiles(event.dataTransfer);
          if (!files.length) return false;
          event.preventDefault();
          canvas.classList.remove('drop-active');
          const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
          insertFiles(files, position);
          return true;
        },
      },
      onUpdate() {
        showDirty();
        refreshToolbar();
      },
      onSelectionUpdate() {
        refreshToolbar();
      },
    });

    bookmarkDialog?.destroy();
    bookmarkDialog = createBookmarkDialog(frame, () => bookmarkLimitFor(editor.getJSON()));
    registerBookmarkEditor(editor, (attrs, onSave) => {
      bookmarkDialog.openEdit(attrs, onSave);
    });

    const formatCommands = {
      bold: () => editor.chain().focus().toggleBold().run(),
      italic: () => editor.chain().focus().toggleItalic().run(),
      bulletList: () => editor.chain().focus().toggleBulletList().run(),
      blockquote: () => editor.chain().focus().toggleBlockquote().run(),
      codeBlock: () => editor.chain().focus().toggleCodeBlock().run(),
      link: () => {
        const previous = editor.getAttributes('link').href || '';
        const input = window.prompt('输入链接地址（留空可移除链接）', previous);
        if (input === null) return;
        const trimmed = input.trim();
        if (!trimmed) {
          editor.chain().focus().extendMarkRange('link').unsetLink().run();
          return;
        }
        const href = /^mailto:/i.test(trimmed) ? trimmed : normalizeBookmarkUrl(trimmed);
        if (!href) {
          notify('链接格式无效，请输入 http(s):// 或 mailto: 地址。', true);
          return;
        }
        editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
      },
    };
    for (const button of buttons) {
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', formatCommands[button.dataset.command]);
    }
    const hrButton = app.querySelector('#insert-hr');
    hrButton.addEventListener('mousedown', (event) => event.preventDefault());
    hrButton.addEventListener('click', () => editor.chain().focus().setHorizontalRule().run());
    format.addEventListener('change', () => {
      const chain = editor.chain().focus();
      if (format.value === 'p') chain.setParagraph().run();
      else chain.setHeading({ level: format.value === 'h2' ? 2 : 3 }).run();
    });
    refreshToolbar();

    canvas.addEventListener('dragover', (event) => {
      if (event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        canvas.classList.add('drop-active');
      }
    });
    canvas.addEventListener('dragleave', (event) => {
      if (!canvas.contains(event.relatedTarget)) canvas.classList.remove('drop-active');
    });
    canvas.addEventListener('drop', (event) => {
      canvas.classList.remove('drop-active');
      if (event.defaultPrevented) return;
      const files = transferFiles(event.dataTransfer);
      if (!files.length) return;
      event.preventDefault();
      insertFiles(files);
    });
    app.querySelector('#insert-bookmark').addEventListener('click', () => {
      if (bookmarkLimitFor(editor.getJSON()) < 1) {
        notify(`每篇文章最多支持 ${BLOG_BOOKMARK_LIMIT} 个网站卡片。`, true);
        return;
      }
      bookmarkDialog.openCreate((items) => {
        const nodes = items.map((attrs) => ({ type: 'blogBookmark', attrs }));
        editor.chain().focus().insertContent(nodes).run();
        if (items.length > 1) notify(`已插入 ${items.length} 个网站卡片`);
      });
    });
    app.querySelector('#insert-diagram').addEventListener('click', () => {
      if (blogDiagramCount(editor.getJSON()) >= BLOG_DIAGRAM_LIMIT) {
        notify(`每篇文章最多支持 ${BLOG_DIAGRAM_LIMIT} 个画板。`, true);
        return;
      }
      editor.chain().focus().insertContent({
        type: 'blogDiagram',
        attrs: { engine: DEFAULT_DIAGRAM_ENGINE, data: '', svg: '', width: 100, caption: '' },
      }).run();
    });
    app.querySelector('#choose-media').addEventListener('click', () => filePicker.click());
    filePicker.addEventListener('change', () => {
      insertFiles(Array.from(filePicker.files));
      filePicker.value = '';
    });
    function drawTags() {
      selectedTags.innerHTML = tags.map((tag, index) =>
        `<button type="button" class="tag-chip" data-remove-tag="${index}" aria-label="移除标签 ${e(tag)}">${e(tag)} <span aria-hidden="true">×</span></button>`).join('');
      for (const button of selectedTags.querySelectorAll('[data-remove-tag]')) {
        button.addEventListener('click', () => {
          tags.splice(Number(button.dataset.removeTag), 1);
          drawTags();
          showDirty();
          tagInput.focus();
        });
      }
    }

    function addTags() {
      const values = tagInput.value.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean);
      if (!values.length) return true;
      const next = [...new Set([...tags, ...values])];
      if (next.length > 12 || next.some(tag => tag.length > 24)) {
        notify('每篇文章最多 12 个标签，每个标签最多 24 字。', true);
        return false;
      }
      tags.splice(0, tags.length, ...next);
      tagInput.value = '';
      drawTags();
      showDirty();
      return true;
    }
    title.addEventListener('input', showDirty);
    summary.addEventListener('input', showDirty);
    app.querySelector('#add-tag').addEventListener('click', addTags);
    tagInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      addTags();
    });
    drawTags();

    async function save(publish) {
      if (busy || !addTags()) return;
      const snapshot = currentVersion();
      if (publish && !snapshot.title) {
        notify('请先填写文章标题。', true);
        title.focus();
        return;
      }
      if (publish && editor.isEmpty) {
        notify('写一点正文、插入媒体或网站卡片后再发布。', true);
        editor.commands.focus();
        return;
      }
      const mediaIds = blogMediaIds(snapshot.doc);
      if (mediaIds.length > BLOG_MEDIA_LIMIT) {
        notify('每篇文章最多支持 32 个媒体文件。', true);
        return;
      }
      if (blogDiagramCount(snapshot.doc) > BLOG_DIAGRAM_LIMIT) {
        notify(`每篇文章最多支持 ${BLOG_DIAGRAM_LIMIT} 个画板。`, true);
        return;
      }
      if (blogBookmarkCount(snapshot.doc) > BLOG_BOOKMARK_LIMIT) {
        notify(`每篇文章最多支持 ${BLOG_BOOKMARK_LIMIT} 个网站卡片。`, true);
        return;
      }
      busy = true;
      const existingChanges = working.get(id);
      const editingSession = editor;
      const action = publish ? 'publish' : 'save';
      const current = records.get(id);
      const payload = { action, id, revision: current?.revision ?? 0, version: snapshot };
      if (new Blob([JSON.stringify(payload)]).size > BLOG_REQUEST_LIMIT) {
        busy = false;
        notify('正文太长，暂时无法保存。请缩短后重试。', true);
        return;
      }
      draftButton.disabled = true;
      publishButton.disabled = true;
      savedStatus.textContent = publish ? '正在发布' : '正在保存';
      try {
        for (const media of mediaIds) {
          const asset = assets.get(media);
          if (!asset?.blob || asset.uploaded) continue;
          savedStatus.textContent = '正在上传媒体';
          await uploadBlogMedia(id, media, asset.blob, ownerSignal);
          asset.uploaded = true;
        }
        savedStatus.textContent = publish ? '正在发布' : '正在保存';
        const saved = await request(payload, true);
        if (ownerSignal.aborted || editor !== editingSession) return;
        records.set(id, {
          ...current,
          ...saved,
          ...(publish
            ? { draft: null, published: snapshot, publishedUpdatedAt: saved.updatedAt }
            : { draft: snapshot }),
        });
        if (working.get(id) === existingChanges) working.delete(id);
        if (publish && !working.has(id)) location.assign('/blog/post?id=' + id);
        else {
          savedStatus.textContent = working.has(id) ? '有未保存的更改' : `已保存 ${shortTime.format(new Date(saved.updatedAt))}`;
          notify(publish ? '已发布。编辑期间的新改动仍待保存。' : '草稿已保存');
        }
      } catch (error) {
        if (ownerSignal.aborted) return;
        savedStatus.textContent = '保存失败';
        const messages = {
          revision_conflict: '文章已在其他页面更新。请先复制本页的更改，再重新打开文章。',
          media_unavailable: '媒体存储暂不可用，当前编辑内容仍在。',
          upload_failed: '媒体上传失败，请重试。',
          missing_media: '有媒体文件尚未上传成功，请重新插入后保存。',
          too_many_media: '每篇文章最多支持 32 个媒体文件。',
          too_many_bookmarks: `每篇文章最多支持 ${BLOG_BOOKMARK_LIMIT} 个网站卡片。`,
          owner_required: '请使用站主账号重新登录。',
          login_required: '登录已过期，请重新登录。',
        };
        notify(messages[error.message] || '保存失败，当前编辑内容仍在，请重试。', true);
      } finally {
        busy = false;
        draftButton.disabled = false;
        publishButton.disabled = false;
      }
    }

    saveDraft = () => save(false);
    draftButton.addEventListener('click', saveDraft);
    publishButton.addEventListener('click', () => save(true));
    app.querySelector('#preview-post').addEventListener('click', () => {
      const current = records.get(id);
      if (addTags()) showPreview(currentVersion(), current?.publishedAt, current?.publishedUpdatedAt);
    });
    if (!record && !working.has(id)) handleFocus(title);
  }

  function unavailable(text) {
    tocObserver?.disconnect();
    const toc = frame.querySelector('#blog-toc');
    if (toc) toc.hidden = true;
    const side = frame.querySelector('.blog-post-side');
    if (side) side.hidden = true;
    app.className = 'list-page';
    app.innerHTML = '<p class="empty-state">' + e(text) + '</p><a class="button" href="/blog" data-astro-reload>返回列表</a>';
  }

  function loginPrompt() {
    app.className = 'list-page';
    const next = encodeURIComponent(location.pathname + location.search);
    app.innerHTML = `<p class="empty-state">请使用站主账号登录后写文章。</p>
      <a class="button" href="/login?next=${next}" data-astro-reload>登录</a>`;
  }

  function loadMedia(items) {
    for (const { id, kind, url } of items) assets.set(id, { kind, url });
  }

  async function checkAccess() {
    const generation = authGeneration;
    const identity = await blogAuth?.getUser();
    if (!isSiteOwnerCandidate(identity?.data.user) || signal.aborted || generation !== authGeneration) return;
    const { owner } = await request({ action: 'access' }, true);
    if (owner && !signal.aborted && generation === authGeneration) ownerId = identity.data.user.id;
  }

  async function load() {
    const id = new URLSearchParams(location.search).get('id');
    const { blogView: view } = frame.dataset;
    const ownerCheck = checkAccess().catch(() => {});
    try {
      if (view === 'list') {
        const posts = await request({ action: 'list' }).catch(() => null);
        if (signal.aborted) return;
        listPage(posts);
        await ownerCheck;
        if (signal.aborted || !ownerId) return;
        const checkedOwner = ownerId;
        const result = await request({ action: 'drafts' }, true).catch(() => []);
        if (!signal.aborted && checkedOwner === ownerId) listOwnerActions(result);
      } else if (view === 'post') {
        if (!id || !blogId.test(id)) return unavailable('没有找到已发布的文章。');
        const post = await request({ action: 'read', id });
        if (signal.aborted) return;
        records.set(id, post);
        loadMedia(post.media);
        articlePage(id);
        await ownerCheck;
        if (signal.aborted || !ownerId) return;
        const link = document.createElement('a');
        link.href = '/blog/edit?id=' + id;
        link.className = 'button quiet';
        link.dataset.astroReload = '';
        link.textContent = '编辑文章';
        app.querySelector('.reader-toolbar').append(link);
      } else {
        await ownerCheck;
        if (signal.aborted) return;
        if (!ownerId) return loginPrompt();
        const checkedOwner = ownerId;
        if (id && !blogId.test(id)) return unavailable('文章地址无效。');
        const post = id ? await request({ action: 'edit', id }, true) : null;
        if (signal.aborted || checkedOwner !== ownerId) return;
        const editorId = id || crypto.randomUUID();
        if (post) {
          records.set(editorId, {
            ...post,
            updatedAt: post.updated_at,
            publishedAt: post.published_at,
            publishedUpdatedAt: post.published_updated_at ?? post.publishedUpdatedAt,
          });
          loadMedia(post.media);
        }
        if (!id) history.replaceState(history.state, '', '/blog/edit?id=' + editorId);
        editorPage(editorId);
      }
    } catch (error) {
      if (signal.aborted) return;
      unavailable(error.message === 'not_found' ? '没有找到已发布的文章。' : '文章暂时无法加载，请稍后刷新。');
    }
  }

  const authListener = blogAuth?.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return;
    if (isSiteOwnerCandidate(session?.user) && (!ownerId || session.user.id === ownerId)) return;
    authGeneration++;
    if (!ownerId) return;
    ownerRequests.abort();
    ownerId = undefined;
    if (frame.dataset.blogView === 'edit') {
      editor?.destroy();
      editor = undefined;
      bookmarkDialog?.destroy();
      bookmarkDialog = undefined;
      saveDraft = undefined;
      if (preview.open) preview.close();
      working.clear();
      records.clear();
      clearAssets();
      loginPrompt();
    } else if (frame.dataset.blogView === 'list') listOwnerActions();
    else app.querySelector('.reader-toolbar a[href^="/blog/edit"]')?.remove();
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && saveDraft) {
      event.preventDefault();
      saveDraft();
    }
    if (event.key === 'Escape') {
      const disclosure = event.target.closest?.('details[open]');
      if (disclosure) {
        disclosure.open = false;
        disclosure.querySelector('summary')?.focus();
      }
    }
  }, { signal });
  document.addEventListener('click', (event) => {
    for (const disclosure of app.querySelectorAll('details[open]')) {
      if (!disclosure.contains(event.target)) disclosure.open = false;
    }
  }, { signal });
  window.addEventListener('beforeunload', (event) => {
    if (working.size) {
      event.preventDefault();
      event.returnValue = true;
    }
  }, { signal });
  document.addEventListener('astro:before-preparation', event => {
    if (working.size && !confirm('还有未保存的更改。要离开编辑页吗？')) event.preventDefault();
  }, { signal });
  preview?.addEventListener('close', () => previewBody.replaceChildren(), { signal });
  document.addEventListener('astro:before-swap', () => {
    lifetime.abort();
    clearTimeout(statusTimer);
    tocObserver?.disconnect();
    authListener?.data.subscription.unsubscribe();
    editor?.destroy();
    bookmarkDialog?.destroy();
    clearAssets();
  }, { once: true, signal });
  void load();
}

document.addEventListener('astro:page-load', mountBlog);
mountBlog();
