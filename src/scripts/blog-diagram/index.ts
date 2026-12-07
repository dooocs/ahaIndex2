import { Node, type NodeViewRendererProps } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

import { isSafeBlogSvg } from '../../lib/blog-content.ts';
import { DEFAULT_DIAGRAM_ENGINE, getDiagramEngine } from './engines/index.ts';

export { DEFAULT_DIAGRAM_ENGINE };

const ALLOWED_SVG_TAGS = new Set([
  'svg', 'g', 'defs', 'style', 'title', 'desc', 'metadata',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath',
  'marker', 'clipPath', 'mask', 'pattern', 'symbol', 'use',
  'linearGradient', 'radialGradient', 'stop',
  'filter', 'feBlend', 'feColorMatrix', 'feComposite', 'feFlood', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feOffset',
  'image',
]);

const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;

function boundedWidth(value: unknown): number {
  return Math.round(Math.max(20, Math.min(100, Number(value) || 100)));
}

function sanitizeStyleText(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/url\s*\(\s*(['"]?)(?!#)(?:javascript:|vbscript:|https?:|\/\/)[^)]*\1\s*\)/gi, '');
}

function isSafeHref(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('#') || SAFE_DATA_IMAGE.test(trimmed);
}

function cleanSvgElement(element: Element): void {
  for (const attr of Array.from(element.attributes)) {
    const name = attr.name.toLowerCase();
    const val = attr.value.trim();
    if (name.startsWith('on')) {
      element.removeAttribute(attr.name);
      continue;
    }
    if (name === 'href' || name === 'xlink:href') {
      if (!isSafeHref(val)) element.removeAttribute(attr.name);
      continue;
    }
    if (name === 'style' && /(?:javascript|vbscript|expression|url\s*\(\s*['"]?(?:https?:|\/\/))/i.test(val)) {
      element.removeAttribute(attr.name);
    }
  }

  if (element.localName === 'style') {
    element.textContent = sanitizeStyleText(element.textContent || '');
    return;
  }

  for (const child of Array.from(element.children)) {
    if (!ALLOWED_SVG_TAGS.has(child.localName)) {
      child.remove();
      continue;
    }
    cleanSvgElement(child);
  }
}

export function sanitizeDiagramSvg(rawSvg: string): SVGSVGElement | null {
  const trimmed = rawSvg.trim();
  if (!trimmed || !isSafeBlogSvg(trimmed)) return null;
  try {
    const doc = new DOMParser().parseFromString(trimmed, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return null;
    const root = doc.documentElement;
    if (!root || root.localName !== 'svg') return null;
    cleanSvgElement(root);
    const widthAttr = root.getAttribute('width');
    const heightAttr = root.getAttribute('height');
    if (!root.getAttribute('viewBox') && widthAttr && heightAttr) {
      const w = parseFloat(widthAttr);
      const h = parseFloat(heightAttr);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        root.setAttribute('viewBox', `0 0 ${w} ${h}`);
      }
    }
    root.removeAttribute('width');
    root.removeAttribute('height');
    root.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    root.classList.add('diagram-svg');
    return document.importNode(root, true) as unknown as SVGSVGElement;
  } catch {
    return null;
  }
}

function renderSvgInto(container: HTMLElement, rawSvg: string, emptyMessage: string): boolean {
  const svgNode = sanitizeDiagramSvg(rawSvg);
  if (svgNode) {
    container.replaceChildren(svgNode);
    return true;
  }
  const placeholder = document.createElement('p');
  placeholder.className = 'diagram-placeholder';
  placeholder.textContent = emptyMessage;
  container.replaceChildren(placeholder);
  return false;
}

export function hydrateDiagrams(root: ParentNode): void {
  for (const figure of root.querySelectorAll<HTMLElement>('figure[data-diagram-svg]')) {
    const rawSvg = figure.dataset.diagramSvg || '';
    const captionText = figure.dataset.caption || '';
    const stage = document.createElement('div');
    stage.className = 'diagram-stage';
    renderSvgInto(stage, rawSvg, '画板内容为空。');
    figure.replaceChildren(stage);
    if (captionText) {
      const figcaption = document.createElement('figcaption');
      figcaption.className = 'diagram-caption';
      figcaption.textContent = captionText;
      figure.append(figcaption);
    }
  }
}

function diagramNodeView({ node, editor, getPos, view }: NodeViewRendererProps) {
  let activeNode = node;
  let isEditing = false;
  let destroyed = false;
  let unmountEngine: (() => void) | null = null;
  let mountToken = 0;

  const dom = document.createElement('div');
  dom.className = 'diagram-editor';
  dom.contentEditable = 'false';

  const figure = document.createElement('figure');
  figure.className = 'diagram-preview';

  const surface = document.createElement('div');
  surface.className = 'diagram-surface';

  const controls = document.createElement('div');
  controls.className = 'media-controls diagram-controls';

  const editButton = document.createElement('button');
  editButton.type = 'button';
  editButton.textContent = '编辑画板';

  const widthLabel = document.createElement('label');
  widthLabel.textContent = '宽度';
  const widthInput = document.createElement('input');
  widthInput.type = 'number';
  widthInput.min = '20';
  widthInput.max = '100';
  widthInput.step = '1';
  widthInput.setAttribute('aria-label', '画板宽度百分比');
  widthLabel.append(widthInput, '%');

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.textContent = '删除画板';

  controls.append(editButton, widthLabel, removeButton);

  const captionInput = document.createElement('input');
  captionInput.type = 'text';
  captionInput.className = 'diagram-caption-input';
  captionInput.maxLength = 255;
  captionInput.placeholder = '添加图注（可选）';
  captionInput.setAttribute('aria-label', '画板图注');

  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'resize-handle';
  handle.setAttribute('aria-label', '拖动调整画板大小，或使用左右方向键');
  handle.title = '拖动调整大小';

  figure.append(surface, controls, captionInput, handle);

  const engineHost = document.createElement('div');
  engineHost.className = 'diagram-engine-host';
  engineHost.hidden = true;

  dom.append(figure, engineHost);

  function currentAdapter() {
    const engineId = String(activeNode.attrs.engine || DEFAULT_DIAGRAM_ENGINE);
    return getDiagramEngine(engineId);
  }

  function showWidth(width: unknown) {
    const bounded = boundedWidth(width);
    figure.style.width = `${bounded}%`;
    widthInput.value = String(bounded);
  }

  function showPreview() {
    const adapter = currentAdapter();
    editButton.hidden = !adapter;
    const hasSvg = renderSvgInto(
      surface,
      String(activeNode.attrs.svg || ''),
      adapter
        ? '空白画板：点击「编辑画板」或双击此处开始绘制'
        : '当前画板引擎已移除，仅保留矢量图只读展示。',
    );
    surface.classList.toggle('is-empty', !hasSvg);
    surface.classList.toggle('is-readonly', !adapter);
    captionInput.value = String(activeNode.attrs.caption || '');
  }

  function selectNodeInEditor() {
    const position = getPos();
    if (typeof position === 'number') editor.commands.setNodeSelection(position);
  }

  function commitAttrs(patch: Record<string, unknown>) {
    const position = getPos();
    if (typeof position !== 'number') return;
    const nextAttrs = { ...activeNode.attrs, ...patch };
    const transaction = view.state.tr.setNodeMarkup(position, undefined, nextAttrs);
    transaction.setSelection(NodeSelection.create(transaction.doc, position));
    view.dispatch(transaction);
  }

  function closeCanvas() {
    mountToken++;
    unmountEngine?.();
    unmountEngine = null;
    engineHost.replaceChildren();
    engineHost.hidden = true;
    figure.hidden = false;
    isEditing = false;
    dom.classList.remove('is-editing');
    showPreview();
  }

  async function openCanvas() {
    if (isEditing || destroyed) return;
    const adapter = currentAdapter();
    if (!adapter) return;
    isEditing = true;
    dom.classList.add('is-editing');
    figure.hidden = true;
    engineHost.hidden = false;
    engineHost.innerHTML = `<div class="diagram-loading">正在加载 ${adapter.label} 画板…</div>`;

    const token = ++mountToken;
    try {
      const mod = await adapter.load();
      if (destroyed || token !== mountToken) return;
      engineHost.replaceChildren();
      unmountEngine = mod.mount(engineHost, {
        initialData: String(activeNode.attrs.data || ''),
        onSave: ({ data, svg }) => {
          commitAttrs({ engine: adapter.id, data, svg });
          closeCanvas();
        },
        onCancel: () => {
          closeCanvas();
        },
      });
    } catch {
      if (destroyed || token !== mountToken) return;
      engineHost.innerHTML = '<div class="diagram-loading is-error">画板加载失败，请刷新后重试。</div>';
    }
  }

  figure.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button, input, label')) return;
    selectNodeInEditor();
  });

  surface.addEventListener('dblclick', (event) => {
    event.preventDefault();
    void openCanvas();
  });

  surface.addEventListener('click', () => {
    if (!activeNode.attrs.svg) void openCanvas();
  });

  editButton.addEventListener('click', () => {
    void openCanvas();
  });

  widthInput.addEventListener('change', () => {
    const width = boundedWidth(widthInput.value);
    commitAttrs({ width });
    showWidth(width);
  });

  widthInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const width = boundedWidth(widthInput.value);
      commitAttrs({ width });
      showWidth(width);
    }
  });

  captionInput.addEventListener('change', () => {
    commitAttrs({ caption: captionInput.value.trim().slice(0, 255) });
  });

  captionInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      captionInput.blur();
    }
  });

  removeButton.addEventListener('click', () => {
    const position = getPos();
    if (typeof position === 'number') {
      editor.chain().focus().deleteRange({ from: position, to: position + activeNode.nodeSize }).run();
    }
  });

  handle.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 2;
      const width = boundedWidth(Number(activeNode.attrs.width || 100) + (event.key === 'ArrowLeft' ? -step : step));
      commitAttrs({ width });
      showWidth(width);
    }
  });

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    selectNodeInEditor();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = boundedWidth(activeNode.attrs.width);
    const editorWidth = view.dom.getBoundingClientRect().width || 1;
    let width = startWidth;
    dom.classList.add('is-resizing');

    function move(pointer: PointerEvent) {
      if (pointer.pointerId !== event.pointerId) return;
      width = boundedWidth(startWidth + ((pointer.clientX - startX) / editorWidth) * 100);
      showWidth(width);
    }

    function end(pointer: PointerEvent) {
      if (pointer.pointerId !== event.pointerId) return;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      dom.classList.remove('is-resizing');
      if (pointer.type === 'pointercancel') showWidth(startWidth);
      else commitAttrs({ width });
    }

    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });

  showWidth(activeNode.attrs.width);
  showPreview();

  if (!activeNode.attrs.svg && !activeNode.attrs.data && editor.isEditable && currentAdapter()) {
    queueMicrotask(() => {
      if (!destroyed && !activeNode.attrs.svg && !activeNode.attrs.data) {
        void openCanvas();
      }
    });
  }

  return {
    dom,
    selectNode() { dom.classList.add('is-selected'); },
    deselectNode() { dom.classList.remove('is-selected'); },
    stopEvent(event: Event) {
      if (isEditing) return true;
      return event.target instanceof Element && Boolean(event.target.closest('button, input, label, .diagram-engine-host'));
    },
    ignoreMutation() { return true; },
    update(nextNode: typeof activeNode) {
      if (nextNode.type !== activeNode.type) return false;
      activeNode = nextNode;
      showWidth(nextNode.attrs.width);
      if (!isEditing) showPreview();
      return true;
    },
    destroy() {
      destroyed = true;
      closeCanvas();
    },
  };
}

export const BlogDiagram = Node.create({
  name: 'blogDiagram',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      engine: { default: DEFAULT_DIAGRAM_ENGINE },
      data: { default: '' },
      svg: { default: '' },
      width: { default: 100 },
      caption: { default: '' },
    };
  },

  renderHTML({ node }) {
    return ['figure', {
      class: 'diagram-figure',
      'data-diagram-engine': node.attrs.engine || DEFAULT_DIAGRAM_ENGINE,
      'data-diagram-svg': node.attrs.svg || '',
      'data-caption': node.attrs.caption || '',
      style: `width: ${boundedWidth(node.attrs.width)}%`,
    }];
  },

  addNodeView() {
    return diagramNodeView;
  },
});
