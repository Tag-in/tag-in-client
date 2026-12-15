import { extractProblem, METADATA_FIELDS } from '../../extract/index.ts';
import type { NodeType, SwitchCase } from '../types.ts';

function metadataChoices(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(METADATA_FIELDS).map(([name, { label }]) => [name, label]),
  );
}

export const ELSE_PORT = 'else';

export const BRANCH_TYPES: Record<string, NodeType> = {
  condition: {
    label: '조건',
    outputs: ['true', 'false'],
    options: { rule: { label: '규칙', input: 'rule' } },
  },
  switch: {
    label: '여러 갈래',
    outputs: [ELSE_PORT],
    outputsFrom: ({ cases }) => {
      const ids = Array.isArray(cases) ? (cases as SwitchCase[]).map(({ id }) => id) : [];

      return [...ids, ELSE_PORT];
    },
    options: { cases: { label: '갈래', input: 'cases' } },
  },
  duplicate: {
    label: '중복 확인',
    outputs: ['duplicate', 'new'],
    options: {
      folder: { label: '비교할 폴더', input: 'folder' },
      moreFolders: { label: '비교할 폴더 더 추가', input: 'folders', optional: true },
      subfolders: { label: '하위 폴더도 비교', input: 'toggle', optional: true },
      criterion: {
        label: '같은 파일로 보는 기준',
        input: 'choice',
        optional: true,
        choices: { nameSize: '이름과 크기가 같은 파일' },
        emptyLabel: '내용이 같은 파일',
      },
    },
  },
  extract: {
    label: '값 추출',
    outputs: ['found', 'missing'],
    options: {
      source: {
        label: '찾을 곳',
        input: 'choice',
        choices: {
          name: '파일 이름',
          content: '파일 내용',
          photo: '사진 정보',
          pdf: 'PDF 정보',
          file: '파일 정보',
        },
      },
      pattern: {
        label: '정규식',
        input: 'text',
        shownWhen: { key: 'source', values: ['name', 'content'] },
      },
      field: {
        label: '항목',
        input: 'choice',
        choices: metadataChoices(),
        shownWhen: { key: 'source', values: ['photo', 'pdf', 'file'] },
      },
    },
    problem: extractProblem,
  },
};
