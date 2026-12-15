import { toText } from '../format.ts';
import { COLLECTION_LIMIT } from '../limits.ts';
import { problem, type FunctionSpec, type Value } from '../types.ts';
import { valuesEqual } from '../value.ts';

function characters(text: string): string[] {
  return Array.from(text.normalize('NFC'));
}

function fromList(list: Value[], index: number, fallback: Value | undefined): Value {
  if (!Number.isInteger(index)) {
    throw problem('type', '목록의 번호는 정수여야 합니다');
  }

  if (index >= 0 && index < list.length) {
    return list[index];
  }

  if (fallback === undefined) {
    throw problem('range', `목록 범위 밖의 번호입니다: ${index}`);
  }

  return fallback;
}

function fromMap(map: Map<string, Value>, key: Value, fallback: Value | undefined): Value {
  if (typeof key !== 'string') {
    throw problem('type', '맵의 키는 텍스트여야 합니다');
  }

  if (map.has(key)) {
    return map.get(key) as Value;
  }

  if (fallback === undefined) {
    throw problem('range', `없는 키입니다: ${key}`);
  }

  return fallback;
}

function sliceBound(value: number, length: number): number {
  const rounded = Math.trunc(value);

  if (rounded < 0) {
    return Math.max(length + rounded, 0);
  }

  return Math.min(rounded, length);
}

function sorted(list: Value[]): Value[] {
  const onlyNumbers = list.every((item) => typeof item === 'number');
  const onlyTexts = list.every((item) => typeof item === 'string');

  if (!onlyNumbers && !onlyTexts) {
    throw problem('type', 'sort는 숫자만 또는 텍스트만 든 목록에 쓸 수 있습니다');
  }

  const copy = [...list];

  if (onlyNumbers) {
    return copy.sort((first, second) => (first as number) - (second as number));
  }

  return copy.sort((first, second) => ((first as string) < (second as string) ? -1 : 1));
}

function numbers(low: number, high: number, step: number): number[] {
  if (step === 0) {
    throw problem('argument', 'range의 간격은 0일 수 없습니다');
  }

  const result: number[] = [];

  for (let value = low; step > 0 ? value < high : value > high; value += step) {
    result.push(value);

    if (result.length > COLLECTION_LIMIT) {
      throw problem('limit', `목록은 ${COLLECTION_LIMIT}개까지만 담을 수 있습니다`);
    }
  }

  return result;
}

export const COLLECTION_FUNCTIONS: Record<string, FunctionSpec> = {
  len: {
    params: ['any'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [value] = args;

      if (typeof value === 'string') {
        return characters(value).length;
      }

      if (Array.isArray(value)) {
        return value.length;
      }

      if (value instanceof Map) {
        return value.size;
      }

      throw problem('type', 'len에는 텍스트, 목록, 맵이 필요합니다');
    },
  },
  get: {
    params: ['any', 'any', 'any'],
    optional: 1,
    returns: 'any',
    run: (args) => {
      const [target, key, fallback] = args;

      if (Array.isArray(target)) {
        if (typeof key !== 'number') {
          throw problem('type', '목록의 번호는 정수여야 합니다');
        }

        return fromList(target, key, fallback);
      }

      if (target instanceof Map) {
        return fromMap(target, key, fallback);
      }

      throw problem('type', 'get에는 목록이나 맵이 필요합니다');
    },
  },
  push: {
    params: ['list', 'any'],
    optional: 0,
    returns: 'list',
    run: (args) => {
      const [list, item] = args as [Value[], Value];

      return [...list, item];
    },
  },
  slice: {
    params: ['list', 'number', 'number'],
    optional: 1,
    returns: 'list',
    run: (args) => {
      const [list, start, end] = args as [Value[], number, number | undefined];
      const to = end === undefined ? list.length : sliceBound(end, list.length);

      return list.slice(sliceBound(start, list.length), to);
    },
  },
  sort: {
    params: ['list'],
    optional: 0,
    returns: 'list',
    run: (args) => sorted(args[0] as Value[]),
  },
  reverse: {
    params: ['list'],
    optional: 0,
    returns: 'list',
    run: (args) => [...(args[0] as Value[])].reverse(),
  },
  indexOf: {
    params: ['list', 'any'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [list, item] = args as [Value[], Value];

      return list.findIndex((candidate) => valuesEqual(candidate, item));
    },
  },
  join: {
    params: ['list', 'text'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [list, separator] = args as [Value[], string];

      return list.map(toText).join(separator);
    },
  },
  range: {
    params: ['number', 'number', 'number'],
    optional: 1,
    returns: 'list',
    run: (args) => {
      const [low, high, step] = args as [number, number, number | undefined];

      return numbers(low, high, step ?? 1);
    },
  },
  keys: {
    params: ['map'],
    optional: 0,
    returns: 'list',
    run: (args) => [...(args[0] as Map<string, Value>).keys()],
  },
  values: {
    params: ['map'],
    optional: 0,
    returns: 'list',
    run: (args) => [...(args[0] as Map<string, Value>).values()],
  },
  has: {
    params: ['map', 'text'],
    optional: 0,
    returns: 'boolean',
    run: (args) => {
      const [map, key] = args as [Map<string, Value>, string];

      return map.has(key);
    },
  },
  put: {
    params: ['map', 'text', 'any'],
    optional: 0,
    returns: 'map',
    run: (args) => {
      const [map, key, item] = args as [Map<string, Value>, string, Value];
      const copy = new Map(map);
      copy.set(key, item);

      return copy;
    },
  },
  remove: {
    params: ['map', 'text'],
    optional: 0,
    returns: 'map',
    run: (args) => {
      const [map, key] = args as [Map<string, Value>, string];
      const copy = new Map(map);
      copy.delete(key);

      return copy;
    },
  },
  split: {
    params: ['text', 'text'],
    optional: 0,
    returns: 'list',
    run: (args) => {
      const [text, separator] = args as [string, string];

      if (separator === '') {
        return Array.from(text.normalize('NFC'));
      }

      return text.split(separator);
    },
  },
  random: {
    params: [],
    optional: 0,
    returns: 'number',
    run: (_args, environment) => (environment.random ?? Math.random)(),
  },
  randomInt: {
    params: ['number', 'number'],
    optional: 0,
    returns: 'number',
    run: (args, environment) => {
      const [low, high] = args as [number, number];

      if (!Number.isInteger(low) || !Number.isInteger(high) || low > high) {
        throw problem('argument', 'randomInt는 low 이하의 high인 정수 두 개가 필요합니다');
      }

      const draw = (environment.random ?? Math.random)();

      return low + Math.floor(draw * (high - low + 1));
    },
  },
};
