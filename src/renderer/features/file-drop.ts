import { useState, type DragEvent } from 'react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import { isBlocked } from './pipeline-status.ts';

export function useFileDrop(
  pipeline: PipelineSummary,
  run: (command: () => Promise<void>) => void,
) {
  const [isDropTarget, setDropTarget] = useState(false);
  const { id } = pipeline;
  const blocked = isBlocked(pipeline) || pipeline.parameters !== undefined;

  function onDragOver(event: DragEvent) {
    if (blocked || !event.dataTransfer.types.includes('Files')) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropTarget(true);
  }

  function onDragLeave(event: DragEvent) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDropTarget(false);
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDropTarget(false);

    const files = Array.from(event.dataTransfer.files);

    if (!blocked && files.length > 0) {
      run(() => window.tagIn.runFiles(id, files));
    }
  }

  return { isDropTarget, handlers: { onDragOver, onDragLeave, onDrop } };
}
