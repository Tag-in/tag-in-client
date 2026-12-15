import { lstat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { currentRuntime } from '../runtime/index.ts';
import { codeOf, isLockError, probeRead } from '../safe-fs/index.ts';

const POLL_MS = 500;

export async function waitUntilComplete(
  path: string,
  signal: AbortSignal,
  stableMs = currentRuntime().stableMs,
): Promise<boolean> {
  let lastSeen = '';
  let unchangedSince = performance.now();

  while (!signal.aborted) {
    try {
      const stats = await lstat(path);

      if (!stats.isFile()) {
        return false;
      }

      const seen = `${stats.size}:${stats.mtimeMs}`;

      if (seen !== lastSeen) {
        lastSeen = seen;
        unchangedSince = performance.now();
      } else if (stats.size > 0 && performance.now() - unchangedSince >= stableMs) {
        await probeRead(path);

        return !signal.aborted;
      }
    } catch (error) {
      if (codeOf(error) === 'ENOENT') {
        return false;
      }

      if (!isLockError(error)) {
        throw error;
      }
    }

    await delay(POLL_MS, undefined, { signal }).catch(() => undefined);
  }

  return false;
}
