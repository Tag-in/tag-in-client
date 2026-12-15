import { problem, typeOf, type Value } from './types.ts';

const PATTERN_TOKENS = /YYYY|MM|DD|HH|mm|ss/g;

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatPattern(date: Date, pattern: string): string {
  const fields: Record<string, string> = {
    YYYY: String(date.getFullYear()).padStart(4, '0'),
    MM: twoDigits(date.getMonth() + 1),
    DD: twoDigits(date.getDate()),
    HH: twoDigits(date.getHours()),
    mm: twoDigits(date.getMinutes()),
    ss: twoDigits(date.getSeconds()),
  };

  return pattern.replace(PATTERN_TOKENS, (token) => fields[token]);
}

export function dateText(date: Date): string {
  const hasTime = date.getHours() !== 0 || date.getMinutes() !== 0 || date.getSeconds() !== 0;
  const pattern = hasTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD';

  return formatPattern(date, pattern);
}

function jsonShape(value: Value): unknown {
  if (value instanceof Date) {
    return dateText(value);
  }

  if (Array.isArray(value)) {
    return value.map(jsonShape);
  }

  if (value instanceof Map) {
    const shape: Record<string, unknown> = {};

    for (const [key, item] of value) {
      shape[key] = jsonShape(item);
    }

    return shape;
  }

  return value;
}

export function jsonText(value: Value): string {
  return JSON.stringify(jsonShape(value));
}

export function toText(value: Value): string {
  const type = typeOf(value);

  if (type === 'none') {
    throw problem('type', '없음은 글자로 바꿀 수 없습니다');
  }

  if (value instanceof Date) {
    return dateText(value);
  }

  if (type === 'list' || type === 'map') {
    throw problem('type', '목록과 맵은 글자로 바꿀 수 없습니다. text()를 쓰세요');
  }

  return String(value);
}

export { PATTERN_TOKENS };
