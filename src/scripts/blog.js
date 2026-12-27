// Owner-only blog editor (/blog/edit). Public /blog list and article pages
// are statically generated (SSG) and use the lightweight blog-reader.ts script.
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
import { anySignal, randomUuid } from '../lib/browser-compat.ts';
import {
  BLOG_BOOKMARK_LIMIT, BLOG_DIAGRAM_LIMIT, BLOG_MEDIA_LIMIT, BLOG_REQUEST_LIMIT,
  blogBookmarkCount, blogDiagramCount, blogId, blogMediaIds, normalizeBookmarkUrl,
} from '../lib/blog-content.ts';
import {
  beijingYearMonth,
  isPlaceholderBlogSlug,
  isValidBlogSlugSegment,
  splitBlogSlug,
  stripBlogSlugYear,
} from '../lib/blog-slug.ts';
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

function mountBlogEditor() {
  const app = document.getElementById('blog-app');
  const frame = app?.closest('[data-blog-view]');
  if (!app || !frame || frame.dataset.blogView !== 'edit' || app.dataset.mounted) return;
  app.dataset.mounted = 'true';

  const status = document.getElementById('blog-status');
  const preview = document.getElementById('blog-preview');
  const previewBody = document.getElementById('blog-preview-body');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const ownerRequests = new AbortController();
  const ownerSignal = anySignal([signal, ownerRequests.signal]);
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
  let saveDraft;
  let statusTimer;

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
    statusTimer = setTimeout(() => { status.hidden = true; }, 6500);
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
      title: '', summary: '', tags: [], slug: '', doc: documentWith(paragraph()),
    };
    const tags = [...(version.tags ?? [])];
    const recordSlug = typeof record?.slug === 'string' ? record.slug : '';
    const recordSlugParts = recordSlug ? splitBlogSlug(recordSlug) : null;
    const slugLocked = Boolean(record?.published && recordSlug && !isPlaceholderBlogSlug(recordSlug));
    const slugYear = recordSlugParts?.year ?? beijingYearMonth(record?.publishedAt).year;
    const initialSlugSegment = slugLocked
      ? (recordSlugParts?.slug ?? '')
      : stripBlogSlugYear(version.slug || recordSlugParts?.slug || '');

    document.title = '写文章 | 向上研究所';
    app.className = 'editor-page';
    app.innerHTML = `
      <div class="editor-top">
        <div class="editor-heading">
          <a class="text-link" href="/blog" data-astro-reload>博客</a>
          <h1>${record?.published ? '编辑文章' : '写文章'}</h1>
          ${recordSlug ? `<a class="text-link" id="published-link" href="/blog/${e(recordSlug)}" target="_blank" rel="noopener">查看线上页 ↗</a>` : '<a class="text-link" id="published-link" hidden target="_blank" rel="noopener">查看线上页 ↗</a>'}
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
            <label for="post-slug">文章地址（Slug）</label>
            <div class="slug-entry">
              <input type="text" id="post-slug" maxlength="80" autocomplete="off" spellcheck="false"
                placeholder="留空发布时按内容翻译" value="${e(initialSlugSegment)}" ${slugLocked ? 'readonly' : ''}>
              <button type="button" class="button quiet" id="suggest-slug" ${slugLocked ? 'hidden' : ''}>按内容生成</button>
            </div>
            <p class="slug-preview" id="slug-preview"></p>
            <p class="slug-hint" id="slug-hint">${slugLocked
              ? '首次发布后地址已锁定，避免已收录链接失效。'
              : isPlaceholderBlogSlug(recordSlug)
                ? '当前为临时地址，可按内容生成正式英文名（发布后锁定）。'
                : '使用小写英文与连字符；留空将在发布时按内容自动翻译并防重。'}</p>
          </div>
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
    const slugInput = app.querySelector('#post-slug');
    const suggestSlugBtn = app.querySelector('#suggest-slug');
    const slugPreview = app.querySelector('#slug-preview');
    const slugHint = app.querySelector('#slug-hint');
    const publishedLink = app.querySelector('#published-link');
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
    let isLocked = slugLocked;

    function updateSlugPreview() {
      const segment = stripBlogSlugYear(slugInput.value).toLowerCase();
      slugPreview.textContent = `/blog/${slugYear}/${segment || '<自动生成>'}`;
    }

    function currentVersion() {
      const slug = stripBlogSlugYear(slugInput.value).toLowerCase();
      return {
        title: title.value.trim(),
        summary: summary.value.trim(),
        tags: [...tags],
        doc: editor.getJSON(),
        ...(slug ? { slug } : {}),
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
    slugInput.addEventListener('input', () => {
      updateSlugPreview();
      if (!isLocked) showDirty();
    });
    suggestSlugBtn.addEventListener('click', async () => {
      if (isLocked || busy) return;
      const current = currentVersion();
      if (!current.title && !current.summary && editor.isEmpty) {
        notify('请先填写标题或正文内容，再按内容生成地址。', true);
        title.focus();
        return;
      }
      suggestSlugBtn.disabled = true;
      const previousLabel = suggestSlugBtn.textContent;
      suggestSlugBtn.textContent = '生成中…';
      try {
        const res = await request({
          action: 'suggest_slug',
          id,
          title: current.title,
          summary: current.summary,
          tags: current.tags,
          doc: current.doc,
          publishedAt: records.get(id)?.publishedAt,
        }, true);
        if (ownerSignal.aborted) return;
        if (res?.slug) {
          slugInput.value = res.slug;
          updateSlugPreview();
          showDirty();
          notify(`已按内容生成地址：/blog/${res.path}`);
        }
      } catch {
        if (!ownerSignal.aborted) notify('暂时无法生成地址，请手动填写或发布时自动生成。', true);
      } finally {
        suggestSlugBtn.disabled = false;
        suggestSlugBtn.textContent = previousLabel;
      }
    });
    app.querySelector('#add-tag').addEventListener('click', addTags);
    tagInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      addTags();
    });
    drawTags();
    updateSlugPreview();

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
      if (snapshot.slug && !isValidBlogSlugSegment(snapshot.slug)) {
        notify('文章地址仅支持 2–80 位小写字母、数字和连字符（例如 ai-tools）。', true);
        slugInput.focus();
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
        const nextSlug = typeof saved.slug === 'string' ? saved.slug : current?.slug;
        records.set(id, {
          ...current,
          ...saved,
          ...(nextSlug ? { slug: nextSlug } : {}),
          ...(publish
            ? {
                draft: null,
                published: snapshot,
                publishedAt: current?.publishedAt ?? saved.updatedAt,
                publishedUpdatedAt: saved.updatedAt,
              }
            : { draft: snapshot }),
        });
        if (working.get(id) === existingChanges) working.delete(id);

        if (publish && nextSlug) {
          const parts = splitBlogSlug(nextSlug);
          if (parts) {
            slugInput.value = parts.slug;
            if (!isPlaceholderBlogSlug(nextSlug)) {
              isLocked = true;
              slugInput.readOnly = true;
              suggestSlugBtn.hidden = true;
              slugHint.textContent = '首次发布后地址已锁定，避免已收录链接失效。';
            }
          }
          updateSlugPreview();
          publishedLink.href = '/blog/' + nextSlug;
          publishedLink.hidden = false;
        }

        savedStatus.textContent = working.has(id)
          ? '有未保存的更改'
          : `${publish ? '已发布' : '已保存'} ${shortTime.format(new Date(saved.updatedAt))}`;

        if (publish) {
          const urlHint = nextSlug ? `/blog/${nextSlug}` : '';
          if (working.has(id)) {
            notify(`已发布${urlHint ? `（${urlHint}）` : ''}。编辑期间的新改动仍待保存。`);
          } else if (saved.deployTriggered) {
            notify(`已发布并触发静态页构建，约 1–2 分钟上线：${urlHint}`);
          } else {
            notify(`已发布${urlHint ? `（${urlHint}）` : ''}，将在下一次静态构建后上线。`);
          }
        } else {
          notify('草稿已保存');
        }
      } catch (error) {
        if (ownerSignal.aborted) return;
        savedStatus.textContent = '保存失败';
        if (error.message === 'slug_conflict') {
          const suggested = error.details?.suggested;
          if (typeof suggested === 'string' && suggested) {
            slugInput.value = suggested;
            updateSlugPreview();
            showDirty();
            notify(`该文章地址已被占用，已自动切换为可用地址「${suggested}」，请再点一次发布。`, true);
          } else {
            notify('该文章地址已被其他文章使用，请修改后重试。', true);
          }
          slugInput.focus();
        } else {
          const messages = {
            revision_conflict: '文章已在其他页面更新。请先复制本页的更改，再重新打开文章。',
            invalid_slug: '文章地址格式无效，仅支持小写字母、数字和连字符。',
            media_unavailable: '媒体存储暂不可用，当前编辑内容仍在。',
            upload_failed: '媒体上传失败，请重试。',
            missing_media: '有媒体文件尚未上传成功，请重新插入后保存。',
            too_many_media: '每篇文章最多支持 32 个媒体文件。',
            too_many_bookmarks: `每篇文章最多支持 ${BLOG_BOOKMARK_LIMIT} 个网站卡片。`,
            owner_required: '请使用站主账号重新登录。',
            login_required: '登录已过期，请重新登录。',
          };
          notify(messages[error.message] || '保存失败，当前编辑内容仍在，请重试。', true);
        }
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
    try {
      await checkAccess();
      if (signal.aborted) return;
      if (!ownerId) return loginPrompt();
      const checkedOwner = ownerId;
      if (id && !blogId.test(id)) return unavailable('文章地址无效。');
      const post = id ? await request({ action: 'edit', id }, true) : null;
      if (signal.aborted || checkedOwner !== ownerId) return;
      const editorId = id || randomUuid();
      if (post) {
        records.set(editorId, {
          ...post,
          updatedAt: post.updated_at,
          publishedAt: post.published_at,
          publishedUpdatedAt: post.published_updated_at ?? post.publishedUpdatedAt,
        });
        loadMedia(post.media ?? []);
      }
      if (!id) history.replaceState(history.state, '', '/blog/edit?id=' + editorId);
      editorPage(editorId);
    } catch (error) {
      if (signal.aborted) return;
      unavailable(error.message === 'not_found' ? '没有找到这篇文章。' : '编辑器暂时无法加载，请稍后刷新。');
    }
  }

  const authListener = blogAuth?.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return;
    if (isSiteOwnerCandidate(session?.user) && (!ownerId || session.user.id === ownerId)) return;
    authGeneration++;
    if (!ownerId) return;
    ownerRequests.abort();
    ownerId = undefined;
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
    authListener?.data.subscription.unsubscribe();
    editor?.destroy();
    bookmarkDialog?.destroy();
    clearAssets();
  }, { once: true, signal });
  void load();
}

document.addEventListener('astro:page-load', mountBlogEditor);
mountBlogEditor();
