import { lstat } from 'node:fs/promises';
import { parse } from 'node:path';
import { readPhoto } from '../content/index.ts';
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
  const photo = await readPhoto(statPath, extension);
  const taken = photo.takenAt ?? mtime;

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
    taken: `${taken.getFullYear()}-${twoDigits(taken.getMonth() + 1)}-${twoDigits(taken.getDate())}`,
    takenYear: String(taken.getFullYear()),
    takenMonth: twoDigits(taken.getMonth() + 1),
    width: String(photo.width),
    height: String(photo.height),
  };
}
