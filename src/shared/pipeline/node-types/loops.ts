import type { NodeType, PipelineNode } from '../types.ts';

export const LOOP_TYPES: Record<string, NodeType> = {
  forEach: {
    label: '항목마다 반복',
    outputs: ['body', 'done'],
    options: {
      source: {
        label: '반복 대상',
        input: 'choice',
        choices: { list: '목록', folder: '폴더', range: '숫자 범위' },
      },
      list: {
        label: '목록 식',
        input: 'expression',
        shownWhen: { key: 'source', values: ['list'] },
      },
      folder: {
        label: '반복할 폴더',
        input: 'folder',
        shownWhen: { key: 'source', values: ['folder'] },
      },
      from: {
        label: '시작값',
        input: 'expression',
        shownWhen: { key: 'source', values: ['range'] },
      },
      to: {
        label: '끝값 (제외)',
        input: 'expression',
        shownWhen: { key: 'source', values: ['range'] },
      },
      step: {
        label: '증가량 (기본 1)',
        input: 'expression',
        optional: true,
        shownWhen: { key: 'source', values: ['range'] },
      },
      itemName: { label: '항목 변수', input: 'text' },
      indexName: { label: '순번 변수 (0부터)', input: 'text' },
    },
  },
  while: {
    label: '조건으로 반복',
    outputs: ['body', 'done'],
    options: { condition: { label: '반복 조건', input: 'expression' } },
  },
  break: { label: '반복 끝내기', outputs: [], options: {} },
  continue: { label: '다음 반복', outputs: [], options: {} },
};

export function isLoop(node: PipelineNode): boolean {
  return node.type === 'forEach' || node.type === 'while';
}

export function isLoopControl(node: PipelineNode): boolean {
  return node.type === 'break' || node.type === 'continue';
}
