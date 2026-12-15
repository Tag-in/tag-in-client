import { lstat } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, relative, sep } from 'node:path';
import { readContent, readPhoto } from '../content/index.ts';
import { wordsUsed } from '../../../shared/condition/index.ts';
import type { PipelineNode, SwitchCase } from '../../../shared/pipeline/index.ts';
import { kindOf } from '../template/index.ts';
import type { FileFacts, Rule } from './types.ts';

function folderOf(watchFolder: string, path: string): string {
  if (watchFolder === '') {
    return '';
  }

  const directory = relative(watchFolder, dirname(path));
  const segments = directory.split(sep);

  if (segments[0] === '..' || isAbsolute(directory)) {
    return '';
  }

  return segments.join('/');
}

export async function readFacts(
  path: string,
  watchFolder: string,
  statPath = path,
): Promise<FileFacts> {
  const { size, birthtime, mtime } = await lstat(statPath);

  const name = basename(path);
  const extension = extname(path).slice(1);

  return {
    name,
    extension,
    kind: kindOf(extension),
    folder: folderOf(watchFolder, path),
    size,
    createdAt: birthtime,
    modifiedAt: mtime,
  };
}

function rulesOf({ type, options }: PipelineNode): Rule[] {
  if (type === 'condition') {
    return [options.rule as Rule];
  }

  if (type === 'switch') {
    return (options.cases as SwitchCase[]).map(({ rule }) => rule);
  }

  if (type === 'trash' && options.only !== undefined) {
    return [options.only as Rule];
  }

  return [];
}

const PHOTO_WORDS = ['taken', 'width', 'height'];

export async function readFactsFor(
  node: PipelineNode,
  path: string,
  watchFolder: string,
  statPath = path,
): Promise<FileFacts> {
  const facts = await readFacts(path, watchFolder, statPath);
  const words = new Set(rulesOf(node).flatMap((rule) => [...wordsUsed(rule)]));

  if (words.has('content')) {
    facts.content = await readContent(statPath, facts.extension);
  }

  if (PHOTO_WORDS.some((word) => words.has(word))) {
    const { takenAt, width, height } = await readPhoto(statPath, facts.extension);

    Object.assign(facts, { takenAt, width, height });
  }

  return facts;
}
