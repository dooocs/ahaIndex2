export type DiagramEngineId = 'excalidraw';

export interface DiagramSavePayload {
  data: string;
  svg: string;
}

export interface DiagramEditorProps {
  initialData: string;
  onSave: (payload: DiagramSavePayload) => void;
  onCancel: () => void;
}

export interface DiagramEngineModule {
  mount: (container: HTMLElement, props: DiagramEditorProps) => () => void;
}

export interface DiagramEngineAdapter {
  id: DiagramEngineId;
  label: string;
  load: () => Promise<DiagramEngineModule>;
}
