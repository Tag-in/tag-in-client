import { PARAMETER_TYPES } from '../functions.ts';
import { parseArguments } from '../../command/index.ts';
import { isRule } from '../../condition/index.ts';
import { parseExpression } from '../../expression/index.ts';
import { isTemplate, usesCounter } from '../../template/index.ts';
import type { Check, InputKind, SwitchCase } from '../types.ts';
import { isRetryOptions } from './control.ts';
import { nameRulesProblem } from './name-rules.ts';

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

export const FOLDER_LIST_LIMIT = 10;

const isFolderList: Check = (value) => {
  if (!Array.isArray(value) || value.length === 0 || value.length > FOLDER_LIST_LIMIT) {
    return false;
  }

  return value.every((folder) => isFolder(folder));
};

const isSubfolder: Check = (value) => {
  if (!isPathWithoutParent(value) || ABSOLUTE_PATH.test(value)) {
    return false;
  }

  return isTemplate(value) && !usesCounter(value);
};

const isArguments: Check = (value) => {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    return parseArguments(value).length > 0;
  } catch {
    return false;
  }
};

const isOutputName: Check = (value) => {
  return typeof value === 'string' && isTemplate(value) && !usesCounter(value);
};

const isExpression: Check = (value) => {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    parseExpression(value);

    return true;
  } catch {
    return false;
  }
};

const isExtension: Check = (value) => {
  return typeof value === 'string' && /^[A-Za-z0-9]{1,16}$/.test(value);
};

export const TIMEOUT_MINUTES = { fallback: 30, limit: 1440 };

const isInteger: Check = (value, field) => {
  const [minimum, maximum] = field?.range ?? [1, 1];

  return Number.isInteger(value) && Number(value) >= minimum && Number(value) <= maximum;
};

const isMinutes: Check = (value) => {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= TIMEOUT_MINUTES.limit;
};

export const SCHEDULE_INTERVAL_LIMIT = 1440;

const isTime: Check = (value) => {
  return typeof value === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
};

const isInterval: Check = (value) => {
  const limit = SCHEDULE_INTERVAL_LIMIT;

  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= limit;
};

export const SCHEDULE_SECONDS_LIMIT = 3600;

const isSeconds: Check = (value) => {
  const limit = SCHEDULE_SECONDS_LIMIT;

  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= limit;
};

export const WATCH_DEPTH_LIMIT = 5;

const isDepth: Check = (value) => {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= WATCH_DEPTH_LIMIT;
};

const isToggle: Check = (value) => {
  return typeof value === 'boolean';
};

export const TEXT_LIMIT = 200;

const isShortText: Check = (value) => {
  return typeof value === 'string' && value !== '' && value.length <= TEXT_LIMIT;
};

const isChoice: Check = (value, field) => {
  return typeof value === 'string' && Object.hasOwn(field?.choices ?? {}, value);
};

export const RECORD_COLUMNS: Record<string, string> = {
  name: '이름',
  ext: '확장자',
  kind: '종류',
  size: '크기(바이트)',
  modified: '수정일',
  processed: '처리 시각',
  path: '경로',
};

const isColumns: Check = (value) => {
  if (!Array.isArray(value) || value.length === 0 || new Set(value).size !== value.length) {
    return false;
  }

  return value.every((column) => Object.hasOwn(RECORD_COLUMNS, String(column)));
};

export const CASE_LIMIT = 10;

export const ELSE_PORT = 'else';

function isSwitchCase(value: unknown): value is SwitchCase {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const { id, name, rule, ...unknown } = value as Record<string, unknown>;
  const hasId = typeof id === 'string' && /^case-[0-9]+$/.test(id);

  return hasId && isText(name) && isRule(rule) && Object.keys(unknown).length === 0;
}

const isCases: Check = (value) => {
  if (!Array.isArray(value) || value.length === 0 || value.length > CASE_LIMIT) {
    return false;
  }

  if (!value.every(isSwitchCase)) {
    return false;
  }

  const ids = new Set(value.map(({ id }) => id));

  return ids.size === value.length;
};

function isMapOf(value: unknown, check: Check): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every((item) => check(item));
}

export const OPTION_CHECKS: Record<InputKind, Check> = {
  folder: isFolder,
  folders: isFolderList,
  subfolder: isSubfolder,
  template: isTemplate,
  expression: isExpression,
  variable: isShortText,
  rule: isRule,
  program: isText,
  arguments: isArguments,
  outputName: isOutputName,
  extension: isExtension,
  minutes: isMinutes,
  integer: isInteger,
  patterns: (value) => {
    if (!Array.isArray(value) || value.length > 64) {
      return false;
    }

    return value.every((pattern) => {
      if (typeof pattern !== 'string' || pattern.length > 255 || /[\\/\r\n]/.test(pattern)) {
        return false;
      }

      return pattern.replace(/^!/, '').trim() !== '';
    });
  },
  depth: isDepth,
  time: isTime,
  interval: isInterval,
  seconds: isSeconds,
  retry: isRetryOptions,
  toggle: isToggle,
  cases: isCases,
  nameRules: (value) => nameRulesProblem(value) === undefined,
  text: isShortText,
  password: (value) =>
    typeof value === 'string' &&
    value.length <= 16384 &&
    (value === 'unset' || /^os:[A-Za-z0-9+/]+=*$/.test(value)),
  choice: isChoice,
  columns: isColumns,
  pipeline: isText,
  callArguments: (value) => isMapOf(value, isExpression),
  parameters: (value) => isMapOf(value, (item) => Object.hasOwn(PARAMETER_TYPES, String(item))),
};
