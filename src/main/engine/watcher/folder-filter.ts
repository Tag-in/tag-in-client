import { basename, extname, sep } from 'node:path';
import { pathKey } from '../path-check/index.ts';

const BUNDLE_EXTENSIONS = new Set([
  '.app',
  '.bundle',
  '.framework',
  '.plugin',
  '.pkg',
  '.rtfd',
  '.pages',
  '.numbers',
  '.key',
  '.photoslibrary',
  '.musiclibrary',
  '.tvlibrary',
  '.fcpbundle',
  '.imovielibrary',
  '.lrlibrary',
  '.xcodeproj',
  '.xcworkspace',
]);

export function isPrivateFolder(path: string): boolean {
  const name = basename(path);
  const extension = extname(name).toLowerCase();

  return name.startsWith('.') || BUNDLE_EXTENSIONS.has(extension);
}

export async function folderFilter(
  root: string,
  destinations: readonly string[],
): Promise<(directory: string) => boolean> {
  const rootKey = await pathKey(root);
  const prefix = `${rootKey}${sep}`;
  const destinationKeys = await Promise.all(destinations.map(pathKey));
  const excluded = destinationKeys
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));

  return (directory) => {
    if (directory === '') {
      return false;
    }

    const segments = directory.split(sep);

    if (segments.some(isPrivateFolder)) {
      return true;
    }

    const key = directory.normalize('NFC').toLowerCase();

    return excluded.some((skipped) => key === skipped || key.startsWith(`${skipped}${sep}`));
  };
}
