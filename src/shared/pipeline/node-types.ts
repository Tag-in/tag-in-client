import { isRule } from '../condition/index.ts';
import { isTemplate } from '../template/index.ts';
import type { Check, InputKind, NodeType, OptionField, Pipeline } from './types.ts';

const ABSOLUTE_PATH = /^([\\/]|[A-Za-z]:[\\/])/;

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
  return isPathWithoutParent(value) && ABSOLUTE_PATH.test(value);
};

const isSubfolder: Check = (value) => {
  if (!isPathWithoutParent(value) || ABSOLUTE_PATH.test(value)) {
    return false;
  }

  return isTemplate(value) && !value.includes('${counter}');
};

export const OPTION_CHECKS: Record<InputKind, Check> = {
  folder: isFolder,
  subfolder: isSubfolder,
  template: isTemplate,
  rule: isRule,
};

const transfer: Record<string, OptionField> = {
  folder: { label: '대상 폴더', input: 'folder' },
  subfolder: { label: '하위 폴더', input: 'subfolder', optional: true },
};

export const NODE_TYPES: Record<string, NodeType> = {
  watch: {
    label: '폴더 감시',
    trigger: true,
    outputs: ['out'],
    options: { folder: { label: '감시 폴더', input: 'folder' } },
  },
  condition: {
    label: '조건',
    outputs: ['true', 'false'],
    options: { rule: { label: '규칙', input: 'rule' } },
  },
  rename: {
    label: '이름 변경',
    outputs: ['out'],
    options: { template: { label: '새 이름', input: 'template' } },
  },
  move: { label: '이동', outputs: ['out'], options: transfer },
  copy: { label: '복사', outputs: ['out'], options: transfer },
  zip: { label: '압축', outputs: ['out'], options: transfer },
  unzip: { label: '해제', outputs: [], options: transfer },
  trash: { label: '휴지통', outputs: [], options: {} },
};

export function folderOptions(pipeline: Pipeline): string[] {
  return pipeline.nodes.flatMap((node) => {
    const fields = Object.entries(NODE_TYPES[node.type].options);
    const folders = fields.filter(([, field]) => field.input === 'folder');

    return folders.flatMap(([key]) => {
      const value = node.options[key];

      return typeof value === 'string' ? [value] : [];
    });
  });
}
