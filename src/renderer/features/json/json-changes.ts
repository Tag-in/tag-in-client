type Entries = Map<string, unknown>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasId(value: unknown): value is Record<string, unknown> & { id: string } {
  return isObject(value) && typeof value.id === 'string';
}

function entriesOf(value: unknown): Entries | undefined {
  if (isObject(value)) {
    return new Map(Object.entries(value));
  }

  if (!Array.isArray(value)) {
    return undefined;
  }

  if (value.every(hasId)) {
    return new Map(value.map((item) => [item.id, item]));
  }

  if (value.every((item) => typeof item === 'string')) {
    return new Map(value.map((item) => [item, item]));
  }

  return new Map(value.map((item, index) => [String(index), item]));
}

function compare(before: unknown, after: unknown, path: string, changes: string[]): void {
  if (JSON.stringify(before) === JSON.stringify(after)) {
    return;
  }

  const earlier = entriesOf(before);
  const later = entriesOf(after);

  if (earlier === undefined || later === undefined) {
    changes.push(`${path} 바뀜`);

    return;
  }

  const count = changes.length;
  const keys = new Set([...earlier.keys(), ...later.keys()]);
  const isList = Array.isArray(after);

  for (const key of keys) {
    const inside = isList ? `${path}[${key}]` : `${path}.${key}`;
    const name = path === '' ? key : inside;

    if (!earlier.has(key)) {
      changes.push(`${name} 추가`);
    } else if (!later.has(key)) {
      changes.push(`${name} 삭제`);
    } else {
      compare(earlier.get(key), later.get(key), name, changes);
    }
  }

  if (changes.length === count) {
    changes.push(`${path} 순서 바뀜`);
  }
}

export function changesOf(before: string, after: string): string[] {
  const changes: string[] = [];

  try {
    compare(JSON.parse(before), JSON.parse(after), '', changes);
  } catch {
    return [];
  }

  return changes;
}
