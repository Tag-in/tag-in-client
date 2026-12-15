import type { NodeType } from '../types.ts';
import { BRANCH_TYPES } from './branches.ts';
import { COMMAND_TYPES } from './commands.ts';
import { FILE_ACTION_TYPES } from './file-actions.ts';
import { RECORD_TYPES } from './records.ts';
import { VARIABLE_TYPES } from './variables.ts';
import { TRIGGER_TYPES } from './triggers.ts';

export const NODE_TYPES: Record<string, NodeType> = {
  ...TRIGGER_TYPES,
  ...BRANCH_TYPES,
  ...FILE_ACTION_TYPES,
  ...RECORD_TYPES,
  ...COMMAND_TYPES,
  ...VARIABLE_TYPES,
};
