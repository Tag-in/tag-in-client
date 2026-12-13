export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

export function fields(
  value: unknown,
  keys: readonly string[],
  where: string,
): Record<string, unknown> {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);

  ensure(isObject, `${where}: 객체가 아닙니다`);

  const unknownKey = Object.keys(value).find((key) => !keys.includes(key));

  ensure(unknownKey === undefined, `${where}: 모르는 필드 '${unknownKey}'`);

  return value as Record<string, unknown>;
}
