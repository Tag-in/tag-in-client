import type { NodeType } from '../types.ts';
import { commandProblem } from './problems.ts';

export const COMMAND_TYPES: Record<string, NodeType> = {
  command: {
    label: '명령',
    outputs: ['out'],
    options: {
      program: { label: '프로그램', input: 'program' },
      arguments: { label: '인자', input: 'arguments' },
      folder: { label: '출력 폴더', input: 'folder', optional: true },
      name: { label: '출력 이름', input: 'outputName', optional: true },
      extension: { label: '확장자', input: 'extension', optional: true },
      timeout: { label: '시간 제한(분)', input: 'minutes', optional: true },
    },
    problem: commandProblem,
  },
};
