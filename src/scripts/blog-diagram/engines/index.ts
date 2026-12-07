import type { DiagramEngineAdapter, DiagramEngineId } from '../types.ts';

export const DEFAULT_DIAGRAM_ENGINE: DiagramEngineId = 'excalidraw';

const registry = new Map<string, DiagramEngineAdapter>([
  [
    'excalidraw',
    {
      id: 'excalidraw',
      label: 'Excalidraw',
      load: () => import('./excalidraw.tsx'),
    },
  ],
]);

export function getDiagramEngine(id: string): DiagramEngineAdapter | null {
  return registry.get(id) ?? null;
}
