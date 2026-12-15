import type { FolderScope } from './types.ts';

function matches(name: string[], pattern: string[]): boolean {
  let cursor = 0;
  let token = 0;
  let star = -1;
  let retry = 0;

  while (cursor < name.length) {
    if (pattern[token] === '*') {
      star = token;
      retry = cursor;
      token += 1;
    } else if (pattern[token] === '?' || pattern[token] === name[cursor]) {
      cursor += 1;
      token += 1;
    } else if (star >= 0) {
      retry += 1;
      cursor = retry;
      token = star + 1;
    } else {
      return false;
    }
  }

  return pattern.slice(token).every((character) => character === '*');
}

export function nameFilter({ patterns = [], caseSensitive }: FolderScope) {
  function characters(value: string): string[] {
    const normalized = value.normalize('NFC');

    return Array.from(caseSensitive ? normalized : normalized.toLowerCase());
  }

  const included: string[][] = [];
  const excluded: string[][] = [];

  for (const pattern of patterns) {
    if (pattern.startsWith('!')) {
      excluded.push(characters(pattern.slice(1)));
    } else {
      included.push(characters(pattern));
    }
  }

  return (name: string): boolean => {
    const letters = characters(name);

    if (excluded.some((pattern) => matches(letters, pattern))) {
      return false;
    }

    return included.length === 0 || included.some((pattern) => matches(letters, pattern));
  };
}
