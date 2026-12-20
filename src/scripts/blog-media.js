import { Node } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

import { blogMediaSize, blogMediaTypes } from '../lib/blog-content.ts';
import { randomUuid } from '../lib/browser-compat.ts';

export const assets = new Map();

export function clearAssets() {
  for (const asset of assets.values()) {
    if (asset.url?.startsWith('blob:')) URL.revokeObjectURL(asset.url);
  }
  assets.clear();
}

export function transferFiles(transfer) {
  if (!transfer) return [];
  return transfer.files.length
    ? Array.from(transfer.files)
    : Array.from(transfer.items ?? [], (item) => (
        item.kind === 'file' ? item.getAsFile() : null
      )).filter(Boolean);
}

export function registerFiles(files) {
  const accepted = [];
  const rejected = [];
  for (const file of files) {
    const suffix = file.name.split('.').pop()?.toLowerCase();
    const extension = Object.keys(blogMediaTypes).find(key => blogMediaTypes[key] === file.type) ??
      (suffix === 'jpeg' ? 'jpg' : suffix);
    const type = Object.hasOwn(blogMediaTypes, extension) ? blogMediaTypes[extension] : null;
    if (!type || file.size === 0 || file.size > blogMediaSize(type)) {
      rejected.push(file.name);
      continue;
    }
    const id = randomUuid() + '.' + extension;
    const kind = type.startsWith('video/') ? 'video' : 'image';
    assets.set(id, {
      name: file.name.slice(0, 255),
      kind,
      blob: file.type === type ? file : file.slice(0, file.size, type),
    });
    accepted.push(id);
  }
  return { accepted, rejected };
}

function source(asset) {
  asset.url ??= URL.createObjectURL(asset.blob);
  return asset.url;
}

function setMedia(container, id, alt) {
  const asset = assets.get(id);
  const fallback = document.createElement('p');
  fallback.className = 'media-error';
  fallback.textContent = asset ? '浏览器无法预览这个文件。' : '找不到这个媒体文件。';
  if (!asset) {
    container.replaceChildren(fallback);
    return;
  }

  const element = document.createElement(asset.kind === 'video' ? 'video' : 'img');
  if (element instanceof HTMLVideoElement) {
    element.controls = true;
    element.playsInline = true;
    element.preload = 'metadata';
    element.setAttribute('aria-label', alt || asset.name || '文章视频');
  } else {
    element.alt = alt || asset.name || '';
    element.loading = 'lazy';
    element.decoding = 'async';
  }
  element.addEventListener('error', () => {
    if (element.isConnected) element.replaceWith(fallback);
  }, { once: true });
  element.src = source(asset);
  container.replaceChildren(element);
}

export function hydrateMedia(root) {
  for (const figure of root.querySelectorAll('figure[data-media-id]')) {
    setMedia(figure, figure.dataset.mediaId, figure.dataset.alt);
  }
}

function boundedWidth(value) {
  return Math.round(Math.max(20, Math.min(100, Number(value) || 100)));
}

function mediaView({ node, editor, getPos, view }) {
  let activeNode = node;
  const dom = document.createElement('div');
  dom.className = 'media-editor';
  dom.contentEditable = 'false';
  const figure = document.createElement('figure');
  figure.className = 'media-preview';
  const surface = document.createElement('div');
  surface.className = 'media-surface';
  const controls = document.createElement('div');
  controls.className = 'media-controls';
  const widthLabel = document.createElement('label');
  widthLabel.textContent = '宽度';
  const number = document.createElement('input');
  number.type = 'number';
  number.min = '20';
  number.max = '100';
  number.step = '1';
  number.setAttribute('aria-label', '媒体宽度百分比');
  widthLabel.append(number, '%');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '删除媒体';
  controls.append(widthLabel, remove);
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'resize-handle';
  handle.setAttribute('aria-label', '拖动调整媒体大小，或使用左右方向键');
  handle.title = '拖动调整大小';
  figure.append(surface, controls, handle);
  dom.append(figure);

  function showWidth(width) {
    figure.style.width = `${width}%`;
    number.value = String(width);
  }

  function select() {
    const position = getPos();
    if (typeof position === 'number') editor.commands.setNodeSelection(position);
  }

  function commitWidth(value) {
    const position = getPos();
    if (typeof position !== 'number') return;
    const width = boundedWidth(value);
    const transaction = view.state.tr.setNodeMarkup(position, undefined, { ...activeNode.attrs, width });
    transaction.setSelection(NodeSelection.create(transaction.doc, position));
    view.dispatch(transaction);
    showWidth(width);
  }

  figure.addEventListener('click', select);
  number.addEventListener('change', () => commitWidth(number.value));
  number.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitWidth(number.value);
    }
  });
  remove.addEventListener('click', () => {
    const position = getPos();
    if (typeof position === 'number') {
      editor.chain().focus().deleteRange({ from: position, to: position + activeNode.nodeSize }).run();
    }
  });
  handle.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 2;
      commitWidth(activeNode.attrs.width + (event.key === 'ArrowLeft' ? -step : step));
    }
  });

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    select();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = activeNode.attrs.width;
    const editorWidth = view.dom.getBoundingClientRect().width;
    let width = startWidth;
    dom.classList.add('is-resizing');

    function move(pointer) {
      if (pointer.pointerId !== event.pointerId) return;
      width = boundedWidth(startWidth + (pointer.clientX - startX) / editorWidth * 100);
      showWidth(width);
    }

    function end(pointer) {
      if (pointer.pointerId !== event.pointerId) return;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      dom.classList.remove('is-resizing');
      if (pointer.type === 'pointercancel') showWidth(startWidth);
      else commitWidth(width);
    }

    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });

  showWidth(node.attrs.width);
  setMedia(surface, node.attrs.mediaId, node.attrs.alt);
  return {
    dom,
    selectNode() { dom.classList.add('is-selected'); },
    deselectNode() { dom.classList.remove('is-selected'); },
    stopEvent(event) {
      return event.target instanceof Element && Boolean(event.target.closest('button, input, label, img, video'));
    },
    ignoreMutation() { return true; },
    update(nextNode) {
      if (nextNode.type !== activeNode.type || nextNode.attrs.mediaId !== activeNode.attrs.mediaId) return false;
      activeNode = nextNode;
      showWidth(nextNode.attrs.width);
      return true;
    },
  };
}

export const BlogMedia = Node.create({
  name: 'blogMedia',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      mediaId: { default: null },
      width: { default: 100 },
      alt: { default: '' },
    };
  },
  renderHTML({ node }) {
    return ['figure', {
      'data-media-id': node.attrs.mediaId,
      'data-alt': node.attrs.alt,
      style: `width: ${boundedWidth(node.attrs.width)}%`,
    }];
  },
  addNodeView() {
    return mediaView;
  },
});
