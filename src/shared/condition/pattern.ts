const SPECIAL_CHARACTERS = /[\\^$.+()[\]{}|]/g;

export function regexPattern(value: string): RegExp {
  const source = value.normalize('NFC');

  return new RegExp(source, 'iu');
}

export function wildcardPattern(value: string): RegExp {
  const normalized = value.normalize('NFC');
  const literal = normalized.replace(SPECIAL_CHARACTERS, '\\$&');
  const source = literal.replaceAll('*', '.*').replaceAll('?', '.');

  return new RegExp(`^${source}$`, 'ius');
}
