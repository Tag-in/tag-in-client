import { setTimeout as sleep } from 'node:timers/promises';
import { currentRuntime } from '../runtime/index.ts';

const LOCK_CODES = ['EBUSY', 'EPERM', 'EACCES'];

const FIRST_DELAY_MS = 100;

export function codeOf(error: unknown): string {
  const { code } = error as NodeJS.ErrnoException;

  return code ?? '';
}

export function isLockError(error: unknown): boolean {
  return LOCK_CODES.includes(codeOf(error));
}

export async function retry<T>(operation: () => Promise<T>): Promise<T> {
  const { lockRetries } = currentRuntime();

  for (let attempt = 0; attempt < lockRetries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isLockError(error)) {
        throw error;
      }

      await sleep(FIRST_DELAY_MS * 2 ** attempt);
    }
  }

  return operation();
}
