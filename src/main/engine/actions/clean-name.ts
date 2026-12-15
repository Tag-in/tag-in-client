const FORBIDDEN = /[<>:"/\\|?*\p{Cc}]/gu;

const TRAILING_DOTS_AND_SPACES = /[. ]+$/;

const RESERVED = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *$/i;

function cleanPart(part: string): string {
  const replaced = part.replace(FORBIDDEN, '_');

  return replaced.replace(TRAILING_DOTS_AND_SPACES, '');
}

function escapeReserved(stem: string): string {
  const [first, ...others] = stem.split('.');

  if (!RESERVED.test(first)) {
    return stem;
  }

  return [`${first}_`, ...others].join('.');
}

export function cleanName(stem: string, extension: string): string {
  const cleanedStem = cleanPart(stem);

  if (cleanedStem === '') {
    throw new Error(`쓸 수 있는 이름이 없습니다: '${stem}'`);
  }

  return escapeReserved(cleanedStem) + cleanPart(extension);
}
