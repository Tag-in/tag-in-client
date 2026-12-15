import { COLLECTION_LIMIT, TEXT_LIMIT, VALUE_DEPTH_LIMIT } from './limits.ts';
import { problem, type Value } from './types.ts';

export function copyValue(value: Value): Value {
  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (Array.isArray(value)) {
    return value.map(copyValue);
  }

  if (value instanceof Map) {
    const copy = new Map<string, Value>();

    for (const [key, item] of value) {
      copy.set(key, copyValue(item));
    }

    return copy;
  }

  return value;
}

export function valuesEqual(left: Value, right: Value): boolean {
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() === right.getTime();
  }

  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, at) => valuesEqual(item, right[at]));
  }

  if (left instanceof Map && right instanceof Map) {
    if (left.size !== right.size) {
      return false;
    }

    for (const [key, item] of left) {
      if (!right.has(key) || !valuesEqual(item, right.get(key) as Value)) {
        return false;
      }
    }

    return true;
  }

  return left === right;
}

export function checkShallow(value: Value): void {
  if (typeof value === 'string' && value.length > TEXT_LIMIT) {
    throw problem('limit', `텍스트는 ${TEXT_LIMIT}자까지만 쓸 수 있습니다`);
  }

  if (Array.isArray(value) && value.length > COLLECTION_LIMIT) {
    throw problem('limit', `목록은 ${COLLECTION_LIMIT}개까지만 담을 수 있습니다`);
  }

  if (value instanceof Map && value.size > COLLECTION_LIMIT) {
    throw problem('limit', `맵은 ${COLLECTION_LIMIT}개까지만 담을 수 있습니다`);
  }
}

export function checkValue(value: Value, depth = 1): void {
  checkShallow(value);
  const isCollection = Array.isArray(value) || value instanceof Map;

  if (isCollection && depth > VALUE_DEPTH_LIMIT) {
    throw problem('limit', `목록과 맵은 ${VALUE_DEPTH_LIMIT}단계까지만 겹칠 수 있습니다`);
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      checkValue(item, depth + 1);
    }
  }

  if (value instanceof Map) {
    for (const item of value.values()) {
      checkValue(item, depth + 1);
    }
  }
}
