import { lstat, realpath } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';

const realpathNative = promisify(realpath.native);

const lstatAsync = promisify(lstat);

async function isMissing(path: string): Promise<boolean> {
  try {
    await lstatAsync(path);

    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT';
  }
}

async function realLocation(path: string): Promise<string> {
  try {
    return await realpathNative(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }

    const missing = await isMissing(path);
    const parent = dirname(path);

    if (!missing || parent === path) {
      throw error;
    }

    const parentLocation = await realLocation(parent);

    return join(parentLocation, basename(path));
  }
}

function isInside(root: string, target: string): boolean {
  const relativePath = relative(root, target);
  const goesUp = relativePath === '..' || relativePath.startsWith(`..${sep}`);

  return !goesUp && !isAbsolute(relativePath);
}

export async function assertAllowed(path: string, allowedDirs: readonly string[]): Promise<void> {
  const segments = path.split(/[\\/]/);

  if (!isAbsolute(path) || segments.includes('..')) {
    throw new Error(`절대 경로가 아니거나 '..'가 들어 있습니다: ${path}`);
  }

  const target = await realLocation(path);

  for (const dir of allowedDirs) {
    const root = await realpathNative(dir).catch(() => undefined);

    if (root !== undefined && isInside(root, target)) {
      return;
    }
  }

  throw new Error(`허용 폴더 밖의 경로입니다: ${path}`);
}

export async function pathKey(path: string): Promise<string> {
  const parent = await realLocation(dirname(path));
  const location = join(parent, basename(path));
  const normalized = location.normalize('NFC');

  return normalized.toLowerCase();
}
