const NAME_LIMIT = 100;

export function toText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function assertNewName(name: string): void {
  if (name === '') {
    throw new Error('파이프라인 이름을 입력해 주세요');
  }

  if (name.length > NAME_LIMIT) {
    throw new Error(`파이프라인 이름은 ${NAME_LIMIT}자까지 쓸 수 있습니다`);
  }
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('JSON 형식이 아닙니다');
  }
}
