import { Node, type NodeViewRendererProps } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

import {
  BLOG_BOOKMARK_LIMIT,
  bookmarkHost,
  blogBookmarkCount,
  normalizeBookmarkTags,
  normalizeBookmarkUrl,
  parseBookmarkBatch,
  type BlogBookmarkAttrs,
  type BlogNode,
} from '../lib/blog-content.ts';

import {
  buildBookmarkCardBody,
  hydrateBookmarks,
  readBookmarkAttrsFromDataset,
} from './blog-bookmark-view.ts';

export { hydrateBookmarks };

type BookmarkEditorInstance = NodeViewRendererProps['editor'];

type BookmarkEditCallback = (
  attrs: BlogBookmarkAttrs,
  onSave: (next: BlogBookmarkAttrs) => void,
) => void;

const editCallbacks = new WeakMap<BookmarkEditorInstance, BookmarkEditCallback>();

export function registerBookmarkEditor(editor: BookmarkEditorInstance, callback: BookmarkEditCallback): void {
  editCallbacks.set(editor, callback);
}

export function currentEditionStamp(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? String(now.getFullYear());
  const month = parts.find((part) => part.type === 'month')?.value ?? String(now.getMonth() + 1).padStart(2, '0');
  return `${year}.${month}`;
}

function bookmarkNodeView({ node, editor, getPos, view }: NodeViewRendererProps) {
  let activeNode = node;

  const dom = document.createElement('div');
  dom.className = 'bookmark-editor';
  dom.contentEditable = 'false';

  const surface = document.createElement('div');
  surface.className = 'bookmark-editor-surface';

  const controls = document.createElement('div');
  controls.className = 'media-controls bookmark-editor-controls';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.textContent = '编辑';

  const archiveBtn = document.createElement('button');
  archiveBtn.type = 'button';

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.textContent = '删除';

  controls.append(editBtn, archiveBtn, removeBtn);
  dom.append(surface, controls);

  function selectSelf() {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (typeof pos === 'number') {
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    }
  }

  function currentAttrs(): BlogBookmarkAttrs {
    const raw = activeNode.attrs ?? {};
    return {
      url: String(raw.url ?? ''),
      title: String(raw.title ?? ''),
      description: String(raw.description ?? ''),
      tip: String(raw.tip ?? ''),
      tags: String(raw.tags ?? ''),
      addedAt: String(raw.addedAt ?? ''),
      status: raw.status === 'archived' ? 'archived' : 'active',
    };
  }

  function updateAttrs(next: BlogBookmarkAttrs) {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (typeof pos !== 'number') return;
    view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, next));
  }

  function render() {
    const attrs = currentAttrs();
    archiveBtn.textContent = attrs.status === 'archived' ? '恢复正常' : '标记失效';
    surface.replaceChildren(buildBookmarkCardBody(attrs, { interactive: false }));
  }

  surface.addEventListener('click', () => {
    selectSelf();
  });

  editBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    selectSelf();
    const cb = editCallbacks.get(editor);
    if (cb) cb(currentAttrs(), updateAttrs);
  });

  archiveBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const attrs = currentAttrs();
    updateAttrs({ ...attrs, status: attrs.status === 'archived' ? 'active' : 'archived' });
  });

  removeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (typeof pos !== 'number') return;
    editor.chain().focus().deleteRange({ from: pos, to: pos + activeNode.nodeSize }).run();
  });

  render();

  return {
    dom,
    update(updated: typeof activeNode) {
      if (updated.type !== activeNode.type) return false;
      activeNode = updated;
      render();
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
    },
    stopEvent(event: Event) {
      return event.target instanceof Element && Boolean(event.target.closest('.bookmark-editor-controls'));
    },
    ignoreMutation() {
      return true;
    },
  };
}

export const BlogBookmark = Node.create({
  name: 'blogBookmark',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      url: { default: '' },
      title: { default: '' },
      description: { default: '' },
      tip: { default: '' },
      tags: { default: '' },
      addedAt: { default: '' },
      status: { default: 'active' },
    };
  },

  parseHTML() {
    return [{
      tag: 'div[data-blog-bookmark="true"]',
      getAttrs: (element) => {
        if (!(element instanceof HTMLElement)) return false;
        const attrs = readBookmarkAttrsFromDataset(element);
        return attrs ?? false;
      },
    }];
  },

  renderHTML({ node }) {
    const url = normalizeBookmarkUrl(String(node.attrs.url ?? '')) ?? '';
    const title = String(node.attrs.title ?? '').trim() || bookmarkHost(url);
    return ['div', {
      class: 'blog-bookmark-card',
      'data-blog-bookmark': 'true',
      'data-url': url,
      'data-title': title,
      'data-description': String(node.attrs.description ?? ''),
      'data-tip': String(node.attrs.tip ?? ''),
      'data-tags': String(node.attrs.tags ?? ''),
      'data-added-at': String(node.attrs.addedAt ?? ''),
      'data-status': node.attrs.status === 'archived' ? 'archived' : 'active',
    }];
  },

  addNodeView() {
    return bookmarkNodeView;
  },
});

export interface BookmarkDialogController {
  openCreate: (onInsert: (items: BlogBookmarkAttrs[]) => void) => void;
  openEdit: (attrs: BlogBookmarkAttrs, onSave: (next: BlogBookmarkAttrs) => void) => void;
  destroy: () => void;
}

export function createBookmarkDialog(
  host: HTMLElement,
  getRemainingCapacity: () => number,
): BookmarkDialogController {
  const dialog = document.createElement('dialog');
  dialog.id = 'blog-bookmark-dialog';
  dialog.className = 'bookmark-dialog';
  dialog.setAttribute('aria-labelledby', 'bookmark-dialog-heading');
  dialog.innerHTML = `
    <header class="preview-toolbar">
      <strong id="bookmark-dialog-heading">插入网站卡片</strong>
      <button type="button" class="button quiet" data-bookmark-close>取消</button>
    </header>
    <div class="bookmark-dialog-body">
      <div class="bookmark-dialog-tabs" role="tablist" aria-label="添加方式">
        <button type="button" role="tab" aria-selected="true" data-tab="single">单条添加</button>
        <button type="button" role="tab" aria-selected="false" data-tab="batch">批量粘贴导入</button>
      </div>
      <form data-panel="single" class="bookmark-form" novalidate>
        <div class="bookmark-form-grid">
          <label class="field">
            <span>网站地址（URL）*</span>
            <input type="url" name="url" placeholder="https://neal.fun" maxlength="2048" required>
          </label>
          <label class="field">
            <span>网站名称</span>
            <input type="text" name="title" placeholder="留空自动使用域名" maxlength="120">
          </label>
        </div>
        <label class="field">
          <span>一句话简介</span>
          <input type="text" name="description" placeholder="让人上瘾的奇怪互动实验" maxlength="300">
        </label>
        <label class="field">
          <span>推荐玩法（选填）</span>
          <input type="text" name="tip" placeholder="例如：把俄罗斯拖到赤道上，看看它缩水了多少" maxlength="300">
        </label>
        <div class="bookmark-form-grid">
          <label class="field">
            <span>标签（逗号分隔）</span>
            <input type="text" name="tags" placeholder="脑洞, 无需登录, 建议电脑端" maxlength="120">
          </label>
          <label class="field">
            <span>收录期数</span>
            <input type="text" name="addedAt" placeholder="2026.12" maxlength="24">
          </label>
        </div>
        <label class="field bookmark-status-field">
          <span>状态</span>
          <select name="status">
            <option value="active">正常可访问</option>
            <option value="archived">已失效（互联网化石）</option>
          </select>
        </label>
        <p class="bookmark-form-error" data-single-error hidden></p>
        <footer class="bookmark-dialog-footer">
          <button type="button" class="button quiet" data-bookmark-close>取消</button>
          <button type="submit" class="button primary" data-single-submit>插入网站</button>
        </footer>
      </form>
      <form data-panel="batch" class="bookmark-form" hidden novalidate>
        <label class="field">
          <span>粘贴网站清单（每行一个，也支持带编号连续文本）</span>
          <textarea name="raw" rows="8" placeholder="1. [neal.fun](https://neal.fun/) — 让人上瘾的奇怪互动实验&#10;2. thetruesize.com — 看国家真实大小 | 把俄罗斯拖到赤道看看 | 地理,无需登录"></textarea>
        </label>
        <div class="bookmark-form-grid">
          <label class="field">
            <span>统一收录期数</span>
            <input type="text" name="batchAddedAt" placeholder="2026.12" maxlength="24">
          </label>
          <label class="field">
            <span>统一附加标签（选填）</span>
            <input type="text" name="batchTags" placeholder="例如：脑洞, 无需登录" maxlength="120">
          </label>
        </div>
        <p class="bookmark-batch-preview" data-batch-preview></p>
        <p class="bookmark-form-error" data-batch-error hidden></p>
        <footer class="bookmark-dialog-footer">
          <button type="button" class="button quiet" data-bookmark-close>取消</button>
          <button type="submit" class="button primary" data-batch-submit>批量插入</button>
        </footer>
      </form>
    </div>
  `;
  host.append(dialog);

  const heading = dialog.querySelector<HTMLElement>('#bookmark-dialog-heading')!;
  const tabBar = dialog.querySelector<HTMLElement>('.bookmark-dialog-tabs')!;
  const tabs = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const singleForm = dialog.querySelector<HTMLFormElement>('form[data-panel="single"]')!;
  const batchForm = dialog.querySelector<HTMLFormElement>('form[data-panel="batch"]')!;
  const singleError = dialog.querySelector<HTMLElement>('[data-single-error]')!;
  const singleSubmit = dialog.querySelector<HTMLButtonElement>('[data-single-submit]')!;
  const batchPreview = dialog.querySelector<HTMLElement>('[data-batch-preview]')!;
  const batchError = dialog.querySelector<HTMLElement>('[data-batch-error]')!;
  const batchRaw = batchForm.elements.namedItem('raw') as HTMLTextAreaElement;
  const batchAddedAt = batchForm.elements.namedItem('batchAddedAt') as HTMLInputElement;
  const batchTags = batchForm.elements.namedItem('batchTags') as HTMLInputElement;

  let mode: 'create' | 'edit' = 'create';
  let onInsertHandler: ((items: BlogBookmarkAttrs[]) => void) | null = null;
  let onSaveHandler: ((next: BlogBookmarkAttrs) => void) | null = null;

  function switchTab(name: 'single' | 'batch') {
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === name));
    }
    singleForm.hidden = name !== 'single';
    batchForm.hidden = name !== 'batch';
    singleError.hidden = true;
    batchError.hidden = true;
    if (name === 'batch') updateBatchPreview();
  }

  function updateBatchPreview() {
    const raw = batchRaw.value.trim();
    if (!raw) {
      batchPreview.textContent = '支持格式：网址 — 简介，或 网址 — 简介 | 推荐玩法 | 标签1,标签2。';
      return;
    }
    const { items, skipped } = parseBookmarkBatch(raw, {
      addedAt: batchAddedAt.value,
      tags: batchTags.value,
    });
    const remaining = getRemainingCapacity();
    const parts = [`已识别 ${items.length} 个网站`];
    if (skipped.length) parts.push(`跳过 ${skipped.length} 行非网址内容`);
    if (items.length > remaining) parts.push(`超出当前剩余额度（最多还能插入 ${remaining} 个）`);
    batchPreview.textContent = parts.join(' · ');
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      switchTab(tab.dataset.tab === 'batch' ? 'batch' : 'single');
    });
  }
  for (const btn of dialog.querySelectorAll('[data-bookmark-close]')) {
    btn.addEventListener('click', () => dialog.close());
  }
  batchRaw.addEventListener('input', updateBatchPreview);
  batchAddedAt.addEventListener('input', updateBatchPreview);
  batchTags.addEventListener('input', updateBatchPreview);

  singleForm.addEventListener('submit', (event) => {
    event.preventDefault();
    singleError.hidden = true;
    const data = new FormData(singleForm);
    const url = normalizeBookmarkUrl(String(data.get('url') ?? ''));
    if (!url) {
      singleError.textContent = '请输入有效的网址（如 https://neal.fun 或 neal.fun）。';
      singleError.hidden = false;
      (singleForm.elements.namedItem('url') as HTMLInputElement).focus();
      return;
    }
    const title = String(data.get('title') ?? '').trim().slice(0, 120) || bookmarkHost(url);
    const attrs: BlogBookmarkAttrs = {
      url,
      title,
      description: String(data.get('description') ?? '').trim().slice(0, 300),
      tip: String(data.get('tip') ?? '').trim().slice(0, 300),
      tags: normalizeBookmarkTags(String(data.get('tags') ?? '')),
      addedAt: String(data.get('addedAt') ?? '').trim().slice(0, 24),
      status: data.get('status') === 'archived' ? 'archived' : 'active',
    };
    if (mode === 'edit') {
      onSaveHandler?.(attrs);
    } else {
      if (getRemainingCapacity() < 1) {
        singleError.textContent = `每篇文章最多支持 ${BLOG_BOOKMARK_LIMIT} 个网站卡片。`;
        singleError.hidden = false;
        return;
      }
      onInsertHandler?.([attrs]);
    }
    dialog.close();
  });

  batchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    batchError.hidden = true;
    const { items } = parseBookmarkBatch(batchRaw.value, {
      addedAt: batchAddedAt.value,
      tags: batchTags.value,
    });
    if (!items.length) {
      batchError.textContent = '没有识别到有效网址，请检查输入格式。';
      batchError.hidden = false;
      batchRaw.focus();
      return;
    }
    const remaining = getRemainingCapacity();
    if (items.length > remaining) {
      batchError.textContent = `每篇文章最多支持 ${BLOG_BOOKMARK_LIMIT} 个网站卡片，当前最多还能插入 ${remaining} 个。`;
      batchError.hidden = false;
      return;
    }
    onInsertHandler?.(items);
    dialog.close();
  });

  function fillSingle(attrs: Partial<BlogBookmarkAttrs>) {
    (singleForm.elements.namedItem('url') as HTMLInputElement).value = attrs.url ?? '';
    (singleForm.elements.namedItem('title') as HTMLInputElement).value = attrs.title ?? '';
    (singleForm.elements.namedItem('description') as HTMLInputElement).value = attrs.description ?? '';
    (singleForm.elements.namedItem('tip') as HTMLInputElement).value = attrs.tip ?? '';
    (singleForm.elements.namedItem('tags') as HTMLInputElement).value = attrs.tags ?? '';
    (singleForm.elements.namedItem('addedAt') as HTMLInputElement).value = attrs.addedAt ?? currentEditionStamp();
    (singleForm.elements.namedItem('status') as HTMLSelectElement).value = attrs.status ?? 'active';
  }

  return {
    openCreate(onInsert) {
      mode = 'create';
      onInsertHandler = onInsert;
      onSaveHandler = null;
      heading.textContent = '插入网站卡片';
      singleSubmit.textContent = '插入网站';
      tabBar.hidden = false;
      fillSingle({ addedAt: currentEditionStamp(), status: 'active' });
      batchRaw.value = '';
      batchAddedAt.value = currentEditionStamp();
      batchTags.value = '';
      switchTab('single');
      dialog.showModal();
      (singleForm.elements.namedItem('url') as HTMLInputElement).focus();
    },
    openEdit(attrs, onSave) {
      mode = 'edit';
      onInsertHandler = null;
      onSaveHandler = onSave;
      heading.textContent = '编辑网站卡片';
      singleSubmit.textContent = '保存修改';
      tabBar.hidden = true;
      fillSingle(attrs);
      switchTab('single');
      dialog.showModal();
      (singleForm.elements.namedItem('title') as HTMLInputElement).focus();
    },
    destroy() {
      dialog.remove();
    },
  };
}

export function bookmarkLimitFor(doc: BlogNode): number {
  return Math.max(0, BLOG_BOOKMARK_LIMIT - blogBookmarkCount(doc));
}
