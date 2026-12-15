import type { Variable } from '../template/index.ts';

export type CommandVariable = Exclude<Variable, 'counter'> | 'input' | 'output' | 'outputDir';

export type CommandValues = Record<CommandVariable, string>;
