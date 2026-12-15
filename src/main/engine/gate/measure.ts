import type { FilePreview } from '../preview/index.ts';

export interface GateMetrics {
  tested: number;
  failed: number;
  trashed: number;
  unchanged: number;
  collided: number;
  limited: number;
  maxIterationsObserved: number;
  failuresByNode: Map<string, number>;
}

function isTrashed(file: FilePreview): boolean {
  return (
    file.error === undefined &&
    file.steps.some((step) => step.operation === 'trash' && step.failedNodeId === undefined)
  );
}

function isUnchanged(file: FilePreview): boolean {
  if (file.error !== undefined || isTrashed(file)) {
    return false;
  }

  return !(file.changed ?? file.steps.some((step) => step.to !== file.source));
}

export function measure(files: readonly FilePreview[]): GateMetrics {
  const metrics: GateMetrics = {
    tested: files.length,
    failed: 0,
    trashed: 0,
    unchanged: 0,
    collided: 0,
    limited: 0,
    maxIterationsObserved: 0,
    failuresByNode: new Map(),
  };

  for (const file of files) {
    metrics.maxIterationsObserved = Math.max(metrics.maxIterationsObserved, file.iterations ?? 0);

    if (file.error !== undefined) {
      metrics.failed += 1;

      if (file.failedNodeId !== undefined) {
        const count = metrics.failuresByNode.get(file.failedNodeId) ?? 0;

        metrics.failuresByNode.set(file.failedNodeId, count + 1);
      }
    }

    if (isTrashed(file)) {
      metrics.trashed += 1;
    }

    if (isUnchanged(file)) {
      metrics.unchanged += 1;
    }

    if (file.reachedLimit === true) {
      metrics.limited += 1;
    }

    if (file.collided === true) {
      metrics.collided += 1;
    }
  }

  return metrics;
}
