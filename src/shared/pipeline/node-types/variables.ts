import type { NodeType } from '../types.ts';

export const SET_OPERATIONS: Record<string, string> = {
  assign: '대입',
  add: '더하기',
  delete: '초기값으로',
};

function setProblem(options: Record<string, unknown>): string | undefined {
  if (options.operation !== 'delete' && typeof options.value !== 'string') {
    return '값을 입력해 주세요';
  }

  return undefined;
}

export const VARIABLE_TYPES: Record<string, NodeType> = {
  set: {
    label: '변수 설정',
    outputs: ['out'],
    options: {
      name: { label: '변수', input: 'variable' },
      operation: { label: '동작', input: 'choice', choices: SET_OPERATIONS },
      value: {
        label: '값',
        input: 'expression',
        optional: true,
        shownWhen: { key: 'operation', values: ['assign', 'add'] },
      },
    },
    problem: setProblem,
  },
};
