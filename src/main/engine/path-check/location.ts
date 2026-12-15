import { lstat, realpath } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';

export const realpathNative = promisify(realpath.native);

const lstatAsync = promisify(lstat);

async function isMissing(path: string): Promise<boolean> {
  try {
    await lstatAsync(path);

    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT';
  }
}

export async function realLocation(path: string): Promise<string> {
  try {
    return await realpathNative(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }

    const missing = await isMissing(path);

    if (!missing) {
      return realpathNative(path);
    }

    const parent = dirname(path);

    if (parent === path) {
      throw error;
    }

    const parentLocation = await realLocation(parent);

    return join(parentLocation, basename(path));
  }
}
