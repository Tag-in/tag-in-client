import { basename, dirname, extname, join } from 'node:path';
import { moveFile, numberedPath, readHead, type OnPlace } from '../safe-fs/index.ts';
import { cleanName } from './clean-name.ts';
import { correctedExtension, HEAD_LENGTH } from './detect-type.ts';
import type { ActionResult } from './types.ts';

export async function planFixExtension(source: string, contentPath = source): Promise<string> {
  const extension = extname(source);
  const head = await readHead(contentPath, HEAD_LENGTH);
  const corrected = correctedExtension(head, extension.slice(1));

  if (corrected === undefined) {
    return source;
  }

  const name = cleanName(basename(source, extension), `.${corrected}`);

  return join(dirname(source), name);
}

export async function executeFixExtension(
  source: string,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planFixExtension(source);
  const path = await moveFile(
    source,
    (number) => numberedPath(target, number),
    allowedDirs,
    onPlace,
  );

  return { operation: 'fixExtension', from: source, to: path };
}
