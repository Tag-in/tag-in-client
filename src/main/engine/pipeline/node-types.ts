import { isAbsolute } from 'node:path';
import { isRule } from '../condition/index.ts';
import { isTemplate } from '../template/index.ts';
import type { Check, NodeType } from './types.ts';

export const isText: Check = (value) => {
  return typeof value === 'string' && value.trim() !== '';
};

function isPathWithoutParent(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') {
    return false;
  }

  const segments = value.split(/[\\/]/);

  return !segments.includes('..');
}

const isFolder: Check = (value) => {
  return isPathWithoutParent(value) && isAbsolute(value);
};

const isSubfolder: Check = (value) => {
  if (!isPathWithoutParent(value) || isAbsolute(value)) {
    return false;
  }

  return isTemplate(value) && !value.includes('${counter}');
};

const transfer: NodeType = {
  outputs: ['out'],
  required: { folder: isFolder },
  optional: { subfolder: isSubfolder },
};

export const NODE_TYPES: Record<string, NodeType> = {
  watch: { trigger: true, outputs: ['out'], required: { folder: isFolder } },
  condition: { outputs: ['true', 'false'], required: { rule: isRule } },
  rename: { outputs: ['out'], required: { template: isTemplate } },
  move: transfer,
  copy: transfer,
};
