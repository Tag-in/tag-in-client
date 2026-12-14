import { useState, type DragEvent } from 'react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';

export function useFileDrop(
  { id, missingFolders }: PipelineSummary,
  run: (command: () => Promise<void>) => void,
) {
  const [isDropTarget, setDropTarget] = useState(false);
  const needsSetup = missingFolders.length > 0;

  function onDragOver(event: DragEvent) {
    if (needsSetup || !event.dataTransfer.types.includes('Files')) {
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

    if (!needsSetup && files.length > 0) {
      run(() => window.tagIn.runFiles(id, files));
    }
  }

  return { isDropTarget, handlers: { onDragOver, onDragLeave, onDrop } };
}
