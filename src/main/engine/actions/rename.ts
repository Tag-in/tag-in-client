import { dirname, extname, join } from 'node:path';
import { moveFile, numberedPath, type Candidate, type OnPlace } from '../safe-fs/index.ts';
import { usesCounter } from '../../../shared/template/index.ts';
import { fileValues, render } from '../template/index.ts';
import { cleanName } from './clean-name.ts';
import type { ActionResult } from './types.ts';

function withoutExtension(name: string, extension: string): string {
  const endsWithExtension = name.toLowerCase().endsWith(extension.toLowerCase());

  if (extension === '' || !endsWithExtension) {
    return name;
  }

  return name.slice(0, -extension.length);
}

export async function planRename(
  source: string,
  template: string,
  statPath = source,
): Promise<Candidate> {
  const values = await fileValues(source, statPath);
  const directory = dirname(source);
  const extension = extname(source);

  function pathFor(counter: number): string {
    const rendered = render(template, { ...values, counter: String(counter) }, '새 이름');
    const stem = withoutExtension(rendered, extension);

    return join(directory, cleanName(stem, extension));
  }

  if (usesCounter(template)) {
    return (number) => pathFor(number + 1);
  }

  const target = pathFor(1);

  return (number) => numberedPath(target, number);
}

export async function executeRename(
  source: string,
  template: string,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const candidate = await planRename(source, template);

  const path = await moveFile(source, candidate, allowedDirs, onPlace);

  return { operation: 'rename', from: source, to: path };
}
