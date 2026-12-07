import React, { useEffect, useMemo, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Excalidraw, exportToSvg } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI, ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import '@excalidraw/excalidraw/index.css';

import {
  BLOG_DIAGRAM_DATA_LIMIT,
  BLOG_DIAGRAM_SVG_LIMIT,
} from '../../../lib/blog-content.ts';
import type { DiagramEditorProps } from '../types.ts';

const DEFAULT_CANVAS_BG = '#faf7ef';

function parseInitialScene(raw: string): ExcalidrawInitialDataState {
  if (!raw.trim()) {
    return {
      appState: { viewBackgroundColor: DEFAULT_CANVAS_BG },
      scrollToContent: true,
    };
  }
  try {
    const parsed = JSON.parse(raw) as {
      elements?: ExcalidrawInitialDataState['elements'];
      appState?: { viewBackgroundColor?: string; gridSize?: number | null };
      files?: ExcalidrawInitialDataState['files'];
    };
    return {
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
      appState: {
        viewBackgroundColor: parsed.appState?.viewBackgroundColor || DEFAULT_CANVAS_BG,
        gridSize: parsed.appState?.gridSize ?? undefined,
      },
      scrollToContent: true,
    };
  } catch {
    return {
      appState: { viewBackgroundColor: DEFAULT_CANVAS_BG },
      scrollToContent: true,
    };
  }
}

function compactExportedSvg(svgEl: SVGSVGElement): string {
  // Strip bulky base64 @font-face rules so exported Crisp SVG stays lightweight.
  for (const styleEl of Array.from(svgEl.querySelectorAll('style'))) {
    const css = styleEl.textContent || '';
    const cleaned = css.replace(/@font-face\s*\{[^}]*data:[^}]*\}/gi, '').trim();
    if (cleaned) styleEl.textContent = cleaned;
    else styleEl.remove();
  }
  const widthAttr = svgEl.getAttribute('width');
  const heightAttr = svgEl.getAttribute('height');
  if (!svgEl.getAttribute('viewBox') && widthAttr && heightAttr) {
    const w = parseFloat(widthAttr);
    const h = parseFloat(heightAttr);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
  }
  svgEl.removeAttribute('width');
  svgEl.removeAttribute('height');
  svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svgEl.setAttribute('class', 'diagram-svg');
  return svgEl.outerHTML;
}

function ExcalidrawWorkbench({ initialData, onSave, onCancel }: DiagramEditorProps) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [saving, setSaving] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');

  const initialScene = useMemo(() => parseInitialScene(initialData), [initialData]);

  useEffect(() => {
    if (!fullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && event.shiftKey) {
        event.preventDefault();
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fullscreen]);

  async function handleCommit() {
    if (!api || saving) return;
    setSaving(true);
    setError('');
    try {
      const elements = api.getSceneElements().filter((element) => !element.isDeleted);
      if (elements.length === 0) {
        onSave({ data: '', svg: '' });
        return;
      }

      const appState = api.getAppState();
      const files = api.getFiles();
      const bgColor = appState.viewBackgroundColor || DEFAULT_CANVAS_BG;

      const svgEl = await exportToSvg({
        elements,
        appState: {
          ...appState,
          exportBackground: true,
          exportWithDarkMode: false,
          viewBackgroundColor: bgColor,
        },
        files,
        exportPadding: 20,
      });

      const svg = compactExportedSvg(svgEl);
      const data = JSON.stringify({
        elements,
        appState: {
          viewBackgroundColor: bgColor,
          gridSize: appState.gridSize ?? null,
        },
        files,
      });

      if (data.length > BLOG_DIAGRAM_DATA_LIMIT) {
        setError('画板数据过大（请避免在画板中粘贴大尺寸位图）。');
        return;
      }
      if (svg.length > BLOG_DIAGRAM_SVG_LIMIT) {
        setError('导出的矢量图过大，请精简画板内容后重试。');
        return;
      }

      onSave({ data, svg });
    } catch {
      setError('导出画板 SVG 失败，请重试。');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`diagram-workbench${fullscreen ? ' is-fullscreen' : ''}`}
      data-diagram-interactive="true"
    >
      <div className="diagram-workbench-bar">
        <span className="diagram-workbench-title">Excalidraw 画板</span>
        <div className="diagram-workbench-actions">
          <button
            type="button"
            className="diagram-bar-btn"
            onClick={() => setFullscreen((value) => !value)}
          >
            {fullscreen ? '退出全屏' : '全屏编辑'}
          </button>
          <button
            type="button"
            className="diagram-bar-btn"
            disabled={saving}
            onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button"
            className="diagram-bar-btn is-primary"
            disabled={saving || !api}
            onClick={handleCommit}
          >
            {saving ? '导出中…' : '完成并生成 SVG'}
          </button>
        </div>
      </div>

      {error && (
        <div className="diagram-workbench-error" role="alert">
          {error}
        </div>
      )}

      <div className="diagram-canvas-host">
        <Excalidraw
          excalidrawAPI={(instance) => setApi(instance)}
          initialData={initialScene}
          langCode="zh-CN"
          UIOptions={{
            canvasActions: {
              loadScene: true,
              saveToActiveFile: false,
              toggleTheme: false,
            },
          }}
        />
      </div>
    </div>
  );
}

export function mount(container: HTMLElement, props: DiagramEditorProps): () => void {
  const root: Root = createRoot(container);
  root.render(React.createElement(ExcalidrawWorkbench, props));
  return () => {
    root.unmount();
  };
}
