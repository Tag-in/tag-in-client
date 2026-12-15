import { COMMAND_VARIABLES } from '../command/index.ts';
import { isVariable } from '../template/index.ts';

export const EXTRACT_GROUP_LIMIT = 10;

export const EXTRACT_VALUE_LIMIT = 200;

export const METADATA_FIELDS: Record<string, { source: string; label: string }> = {
  촬영일: { source: 'photo', label: '사진 · 촬영일' },
  카메라: { source: 'photo', label: '사진 · 카메라' },
  사진너비: { source: 'photo', label: '사진 · 너비' },
  사진높이: { source: 'photo', label: '사진 · 높이' },
  PDF제목: { source: 'pdf', label: 'PDF · 제목' },
  PDF저자: { source: 'pdf', label: 'PDF · 저자' },
  쪽수: { source: 'pdf', label: 'PDF · 쪽수' },
  PDF작성일: { source: 'pdf', label: 'PDF · 작성일' },
  파일크기: { source: 'file', label: '파일 · 크기(바이트)' },
  수정일: { source: 'file', label: '파일 · 수정일' },
  생성일: { source: 'file', label: '파일 · 생성일' },
};

export const METADATA_SOURCES = ['photo', 'pdf', 'file'];

const GROUP_NAME = /\(\?<([\p{L}_][\p{L}\p{N}_]*)>/gu;

export function groupNames(pattern: string): string[] {
  return [...pattern.matchAll(GROUP_NAME)].map((match) => match[1]);
}

export function extractedNames(options: Record<string, unknown>): string[] {
  if (METADATA_SOURCES.includes(String(options.source))) {
    return typeof options.field === 'string' ? [options.field] : [];
  }

  return groupNames(String(options.pattern));
}

function isReserved(name: string): boolean {
  return isVariable(name) || (COMMAND_VARIABLES as readonly string[]).includes(name);
}

function metadataProblem(options: Record<string, unknown>): string | undefined {
  const entry = METADATA_FIELDS[String(options.field)];

  if (entry === undefined || entry.source !== options.source) {
    return '찾을 곳에 맞는 항목을 골라 주세요';
  }

  return undefined;
}

export function extractProblem(options: Record<string, unknown>): string | undefined {
  if (METADATA_SOURCES.includes(String(options.source))) {
    return metadataProblem(options);
  }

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
