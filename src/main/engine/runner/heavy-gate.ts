import { CANCELLED } from '../actions/index.ts';
import { currentRuntime } from '../runtime/index.ts';

const HEAVY_TYPES: ReadonlySet<string> = new Set([
  'zip',
  'unzip',
  'imageConvert',
  'imageResize',
  'stripMetadata',
  'convertEncoding',
  'duplicate',
  'command',
]);

const waiting: Array<() => void> = [];

let active = 0;

export function isHeavy(type: string): boolean {
  return HEAVY_TYPES.has(type);
}

function wakeWaiting(): void {
  while (waiting.length > 0 && active < currentRuntime().heavyLimit) {
    const wake = waiting.shift();

    wake?.();
  }
}

async function acquire(signal: AbortSignal | undefined): Promise<void> {
  if (signal?.aborted) {
    throw new Error(CANCELLED);
  }

  if (active < currentRuntime().heavyLimit && waiting.length === 0) {
    active += 1;

    return;
  }

  await new Promise<void>((resolve, reject) => {
    function onAbort(): void {
      const index = waiting.indexOf(start);

      if (index >= 0) {
        waiting.splice(index, 1);
      }

      reject(new Error(CANCELLED));
    }

    function start(): void {
      signal?.removeEventListener('abort', onAbort);
      active += 1;
      resolve();
    }

    signal?.addEventListener('abort', onAbort, { once: true });
    waiting.push(start);
  });
}

export async function withHeavySlot<Result>(
  signal: AbortSignal | undefined,
  task: () => Promise<Result>,
): Promise<Result> {
  await acquire(signal);

  try {
    return await task();
  } finally {
    active -= 1;
    wakeWaiting();
  }
}
