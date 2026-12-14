import { lstat } from 'node:fs/promises';
import { parse } from 'node:path';
import { kindOf } from '../../../shared/template/index.ts';
import type { TemplateValues } from './types.ts';

function twoDigits(number: number): string {
  return String(number).padStart(2, '0');
}

export async function fileValues(
  path: string,
  statPath = path,
): Promise<Omit<TemplateValues, 'counter'>> {
  const { name, ext } = parse(path);
  const extension = ext.slice(1);

  const { mtime } = await lstat(statPath);

  const year = String(mtime.getFullYear());
  const month = twoDigits(mtime.getMonth() + 1);
  const day = twoDigits(mtime.getDate());

  return {
    name,
    ext: extension,
    date: `${year}-${month}-${day}`,
    year,
    month,
    kind: kindOf(extension),
  };
}
