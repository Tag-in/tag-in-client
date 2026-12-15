import { useState, useSyncExternalStore, type DragEvent } from 'react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import { isBlocked, isFunction } from './pipeline-status.ts';

const listeners = new Set<() => void>();

let isDragging = false;
let depth = 0;

function setDragging(next: boolean): void {
  if (isDragging === next) {
    return;
  }

  isDragging = next;
  listeners.forEach((listener) => listener());
}

function hasFiles(event: globalThis.DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') === true;
}

function onWindowDragEnter(event: globalThis.DragEvent): void {
  if (hasFiles(event)) {
    depth += 1;
    setDragging(true);
  }
}

function onWindowDragLeave(event: globalThis.DragEvent): void {
  if (hasFiles(event)) {
    depth = Math.max(0, depth - 1);
    setDragging(depth > 0);
  }
}

function onWindowDragEnd(): void {
  depth = 0;
  setDragging(false);
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener('dragenter', onWindowDragEnter);
    window.addEventListener('dragleave', onWindowDragLeave);
    window.addEventListener('drop', onWindowDragEnd);
    window.addEventListener('dragend', onWindowDragEnd);
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      window.removeEventListener('dragenter', onWindowDragEnter);
      window.removeEventListener('dragleave', onWindowDragLeave);
      window.removeEventListener('drop', onWindowDragEnd);
      window.removeEventListener('dragend', onWindowDragEnd);
      onWindowDragEnd();
    }
  };
}

function getDragging(): boolean {
  return isDragging;
}

export function useFileDrop(
  pipeline: PipelineSummary,
  run: (command: () => Promise<void>) => void,
) {
  const [isDropTarget, setDropTarget] = useState(false);
  const isFileDragging = useSyncExternalStore(subscribe, getDragging);
  const { id } = pipeline;
  const blocked = isBlocked(pipeline) || isFunction(pipeline);
  const canDrop = !blocked;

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

  return {
    isDropTarget,
    isReadyToDrop: canDrop && isFileDragging,
    canDrop,
    handlers: { onDragOver, onDragLeave, onDrop },
  };
}
