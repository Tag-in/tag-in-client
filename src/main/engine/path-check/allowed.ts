import { isAbsolute, relative, sep } from 'node:path';
import { realLocation, realpathNative } from './location.ts';

function isInside(root: string, target: string): boolean {
  const relativePath = relative(root, target);
  const goesUp = relativePath === '..' || relativePath.startsWith(`..${sep}`);

  return !goesUp && !isAbsolute(relativePath);
}

export async function isWithin(folder: string, path: string): Promise<boolean> {
  const root = await realLocation(folder).catch(() => folder);
  const target = await realLocation(path).catch(() => path);

  return isInside(root, target);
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
