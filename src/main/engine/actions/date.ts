import { extname, parse } from 'node:path';
import { readPhoto } from '../content/index.ts';

const DATE_IN_NAME =
  /(?<![0-9])((?:19|20)[0-9]{2})([-_.]?)(0[1-9]|1[0-2])\2(0[1-9]|[12][0-9]|3[01])(?:[-_ T]?([01][0-9]|2[0-3])([0-5][0-9])([0-5][0-9]))?(?![0-9])/;

function dateInName(name: string): number {
  const found = DATE_IN_NAME.exec(name);

  if (found !== null) {
    const [, year, , month, day, hour = 0, minute = 0, second = 0] = found;
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    );

    if (date.getDate() === Number(day)) {
      return date.getTime();
    }
  }

  throw new Error(`파일 이름에서 날짜를 찾지 못했습니다: ${name}`);
}

export async function planModifiedTime(
  source: string,
  basis: string,
  now = Date.now(),
  statPath = source,
): Promise<number> {
  if (basis === 'now') {
    return now;
  }

  if (basis === 'taken') {
    const { takenAt } = await readPhoto(statPath, extname(source).slice(1));

    if (takenAt === undefined) {
      throw new Error(`사진을 찍은 날을 찾지 못했습니다: ${parse(source).base}`);
    }

    return takenAt.getTime();
  }

  return dateInName(parse(source).name);
}
