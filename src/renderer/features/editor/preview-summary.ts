import type { FilePreview } from '../../../shared/ipc/index.ts';

export type Outcome = 'changed' | 'unchanged' | 'failed';

export function outcomeOf({ source, steps, error }: FilePreview): Outcome {
  if (error !== undefined) {
    return 'failed';
  }

  const isChanged = steps.some(({ operation, to }) => operation === 'trash' || to !== source);

  return isChanged ? 'changed' : 'unchanged';
}
