import type { FilePreview } from '../preview/index.ts';

export interface GateMetrics {
  tested: number;
  failed: number;
  trashed: number;
  unchanged: number;
  collided: number;
  limited: number;
  failuresByNode: Map<string, number>;
}

function isTrashed(file: FilePreview): boolean {
  const last = file.steps.at(-1);

  return file.error === undefined && last?.operation === 'trash';
}

function isUnchanged(file: FilePreview): boolean {
  if (file.error !== undefined || isTrashed(file)) {
    return false;
  }

  return file.steps.every((step) => step.to === file.source);
}

export function measure(files: readonly FilePreview[]): GateMetrics {
  const metrics: GateMetrics = {
    tested: files.length,
    failed: 0,
    trashed: 0,
    unchanged: 0,
    collided: 0,
    limited: 0,
    failuresByNode: new Map(),
  };

  for (const file of files) {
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
