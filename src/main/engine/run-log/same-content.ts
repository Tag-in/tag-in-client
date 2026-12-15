import type { SeenFile } from './types.ts';

export const COARSEST_TIMESTAMP_MS = 2000;

type Content = Pick<SeenFile, 'size' | 'modifiedAt'>;

export function isSameContent(first: Content, second: Content): boolean {
  const timeDifference = Math.abs(first.modifiedAt - second.modifiedAt);

  return first.size === second.size && timeDifference <= COARSEST_TIMESTAMP_MS;
}
