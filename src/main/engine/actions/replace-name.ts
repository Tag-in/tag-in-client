import { dirname, extname, join, basename } from 'node:path';
import { moveFile, numberedPath, type OnPlace } from '../safe-fs/index.ts';
import { cleanName } from './clean-name.ts';
import type { NameRule } from '../../../shared/pipeline/index.ts';
import type { ActionResult, ReplaceOptions } from './types.ts';

const SPECIAL = /[.*+?^${}()|[\]\\]/g;

const SEPARATORS = { trim: ' ', underscore: '_', hyphen: '-' };

function replaced(stem: string, { find, replace = '', regex }: ReplaceOptions): string {
  if (find === undefined) {
    return stem;
  }

  const wanted = find.normalize('NFC');

  if (regex) {
    return stem.replace(new RegExp(wanted, 'giu'), replace);
  }

  const literal = wanted.replace(SPECIAL, '\\$&');

  return stem.replace(new RegExp(literal, 'giu'), () => replace);
}

function spaced(stem: string, spaces: ReplaceOptions['spaces']): string {
  if (spaces === undefined) {
    return stem;
  }

  const words = stem.trim().split(/\s+/);

  return words.join(SEPARATORS[spaces]);
}

function cased(stem: string, letterCase: ReplaceOptions['letterCase']): string {
  if (letterCase === 'lower') {
    return stem.toLowerCase();
  }

  if (letterCase === 'upper') {
    return stem.toUpperCase();
  }

  return stem;
}

function applied(stem: string, rule: NameRule): string {
  if (rule.kind === 'replace') {
    return replaced(stem, rule);
  }

  if (rule.kind === 'prefix') {
    return rule.text.normalize('NFC') + stem;
  }

  if (rule.kind === 'suffix') {
    return stem + rule.text.normalize('NFC');
  }

  if (rule.kind === 'cutStart') {
    return Array.from(stem).slice(rule.count).join('');
  }

  if (rule.kind === 'cutEnd') {
    return Array.from(stem).slice(0, -rule.count).join('');
  }

  if (rule.kind === 'letterCase') {
    return cased(stem, rule.mode);
  }

  return spaced(stem, rule.mode);
}

export function planReplaceName(source: string, options: ReplaceOptions): string {
  const extension = extname(source);
  const stem = basename(source, extension).normalize('NFC');
  const basic = cased(spaced(replaced(stem, options), options.spaces), options.letterCase);
  const changed = (options.rules ?? []).reduce(applied, basic);

  return join(dirname(source), cleanName(changed, extension));
}

export async function executeReplaceName(
  source: string,
  options: ReplaceOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = planReplaceName(source, options);
  const path = await moveFile(
    source,
    (number) => numberedPath(target, number),
    allowedDirs,
    onPlace,
  );

  return { operation: 'replaceName', from: source, to: path };
}
