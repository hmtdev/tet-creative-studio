import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasController, type EditorSnapshotState } from '../core/canvas/CanvasController';

const INITIAL_STATE: EditorSnapshotState = {
  canvasWidth: 1080,
  canvasHeight: 1080,
  zoom: 0.5,
  canUndo: false,
  canRedo: false,
  selected: null,
  layers: [],
  people: [],
  hasQr: false,
  revision: 0,
};

export function useEditor(onDirty?: () => void) {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<CanvasController | null>(null);
  const [state, setState] = useState<EditorSnapshotState>(INITIAL_STATE);
  const [ready, setReady] = useState(false);
  const onDirtyRef = useRef(onDirty);
  onDirtyRef.current = onDirty;

  useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;
    const ctrl = new CanvasController(
      el,
      (next) => setState(next),
      () => onDirtyRef.current?.()
    );
    controllerRef.current = ctrl;
    setReady(true);

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
      setReady(false);
    };
  }, []);

  const getController = useCallback(() => controllerRef.current, []);

  return {
    canvasElRef,
    controller: controllerRef.current,
    getController,
    state,
    ready,
  };
}
