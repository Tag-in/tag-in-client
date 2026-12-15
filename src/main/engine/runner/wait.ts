import { setTimeout as sleep } from 'node:timers/promises';
import { CANCELLED } from '../actions/index.ts';

export async function waitForSeconds(seconds: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new Error(CANCELLED);
  }

  if (seconds === 0) {
    return;
  }

  try {
    await sleep(seconds * 1000, undefined, { signal });
  } catch (error) {
    if (signal?.aborted) {
      throw new Error(CANCELLED);
    }

    throw error;
  }
}
