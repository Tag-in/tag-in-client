import { lstat } from 'node:fs/promises';
import { isRetryOptions } from '../../../shared/pipeline/index.ts';
import { CANCELLED, CommandExecutionError } from '../actions/index.ts';
import { codeOf } from '../safe-fs/index.ts';
import { waitForSeconds } from './wait.ts';

const FILE_CALLS = new Set([
  'open',
  'stat',
  'lstat',
  'read',
  'readdir',
  'realpath',
  'mkdir',
  'rename',
  'copyfile',
  'utime',
  'utimes',
  'unlink',
]);

const CONFIG_CODES = new Set(['EINVAL', 'EISDIR', 'ENOTDIR', 'ENAMETOOLONG', 'ENOTSUP']);

export async function canRetryFile(
  error: unknown,
  planned?: string,
  folder?: string,
): Promise<boolean> {
  if (!(error instanceof Error)) {
    return false;
  }

  const { syscall, path } = error as NodeJS.ErrnoException;
  const code = codeOf(error);
  const isMissingFolder = code === 'ENOENT' && folder !== undefined && path === folder;

  if (!FILE_CALLS.has(syscall ?? '') || code === '' || CONFIG_CODES.has(code) || isMissingFolder) {
    return false;
  }

  if (planned === undefined) {
    return true;
  }

  try {
    await lstat(planned);

    return false;
  } catch (problem) {
    return codeOf(problem) === 'ENOENT';
  }
}

export function canRetryCommand(error: unknown): boolean {
  return error instanceof CommandExecutionError && error.message !== CANCELLED;
}

export async function retryNode<Result>(
  options: unknown,
  signal: AbortSignal | undefined,
  task: () => Promise<Result>,
  canRetry: (error: unknown) => boolean | Promise<boolean> = canRetryFile,
): Promise<Result> {
  if (!isRetryOptions(options)) {
    return task();
  }

  for (let attempt = 0; ; attempt += 1) {
    if (signal?.aborted) {
      throw new Error(CANCELLED);
    }

    try {
      return await task();
    } catch (error) {
      if (signal?.aborted || attempt >= options.attempts || !(await canRetry(error))) {
        throw error;
      }

      await waitForSeconds(options.delaySeconds, signal);
    }
  }
}
