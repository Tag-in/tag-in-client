import { setTimeout as sleep } from 'node:timers/promises';

const LOCK_CODES = ['EBUSY', 'EPERM', 'EACCES'];

const RETRY_DELAYS_MS = [100, 200, 400, 800, 1600];

export function codeOf(error: unknown): string {
  const { code } = error as NodeJS.ErrnoException;

  return code ?? '';
}

export function isLockError(error: unknown): boolean {
  return LOCK_CODES.includes(codeOf(error));
}

export async function retry<T>(operation: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await operation();
    } catch (error) {
      if (!isLockError(error)) {
        throw error;
      }

      await sleep(delay);
    }
  }

  return operation();
}
