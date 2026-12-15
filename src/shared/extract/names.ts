import { COMMAND_VARIABLES } from '../command/index.ts';
import { isVariable } from '../template/index.ts';

export const EXTRACT_GROUP_LIMIT = 10;

export const EXTRACT_VALUE_LIMIT = 200;

const GROUP_NAME = /\(\?<([\p{L}_][\p{L}\p{N}_]*)>/gu;

export function groupNames(pattern: string): string[] {
  return [...pattern.matchAll(GROUP_NAME)].map((match) => match[1]);
}

function isReserved(name: string): boolean {
  return isVariable(name) || (COMMAND_VARIABLES as readonly string[]).includes(name);
}

export function extractProblem(options: Record<string, unknown>): string | undefined {
  const pattern = options.pattern as string;

  try {
    new RegExp(pattern, 'u');
  } catch {
    return '정규식이 잘못됐습니다';
  }

  const names = groupNames(pattern);

  if (names.length === 0) {
    return '값 이름을 정한 묶음이 하나 이상 필요합니다. 예: (?<회사>[^_]+)';
  }

  if (names.length > EXTRACT_GROUP_LIMIT) {
    return `값은 ${EXTRACT_GROUP_LIMIT}개까지 뽑을 수 있습니다`;
  }

  if (new Set(names).size !== names.length) {
    return '같은 값 이름을 두 번 쓸 수 없습니다';
  }

  const reserved = names.find(isReserved);

  if (reserved !== undefined) {
    return `'${reserved}'은 이미 쓰는 변수 이름입니다`;
  }

  return undefined;
}
