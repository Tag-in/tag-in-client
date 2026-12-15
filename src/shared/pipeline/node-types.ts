import { parseArguments, usesVariable } from '../command/index.ts';
import { isRule } from '../condition/index.ts';
import { extractProblem } from '../extract/index.ts';
import { isTemplate } from '../template/index.ts';
import type {
  Check,
  InputKind,
  NodeType,
  OptionField,
  Pipeline,
  PipelineNode,
  SwitchCase,
  WatchScope,
} from './types.ts';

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
  return typeof value === 'string' && isTemplate(value) && !value.includes('${counter}');
};

const isExtension: Check = (value) => {
  return typeof value === 'string' && /^[A-Za-z0-9]{1,16}$/.test(value);
};

export const TIMEOUT_MINUTES = { fallback: 30, limit: 1440 };

const isMinutes: Check = (value) => {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= TIMEOUT_MINUTES.limit;
};

function commandProblem(options: Record<string, unknown>): string | undefined {
  const parsed = parseArguments(options.arguments as string);
  const hasFolder = options.folder !== undefined;

  if (usesVariable(parsed, 'output')) {
    const hasFileName = options.name !== undefined && options.extension !== undefined;

    if (!hasFolder || !hasFileName) {
      return '${output}을 쓰면 출력 폴더, 출력 이름, 확장자가 필요합니다';
    }
  }

  if (usesVariable(parsed, 'outputDir') && !hasFolder) {
    return '${outputDir}를 쓰면 출력 폴더가 필요합니다';
  }

  return undefined;
}

function imageResizeProblem(options: Record<string, unknown>): string | undefined {
  if (options.longSide === undefined && options.rotate === undefined) {
    return '줄일 크기나 회전 중 하나는 정해 주세요';
  }

  return undefined;
}

function replaceNameProblem(options: Record<string, unknown>): string | undefined {
  const { find, regex, letterCase, spaces } = options;

  if (find === undefined && letterCase === undefined && spaces === undefined) {
    return '찾을 말, 대소문자, 공백 정리 중 하나는 정해 주세요';
  }

  if (regex === true && typeof find === 'string') {
    try {
      new RegExp(find, 'u');
    } catch {
      return '정규식이 잘못됐습니다';
    }
  }

  return undefined;
}

export const SCHEDULE_INTERVAL_LIMIT = 1440;

const isTime: Check = (value) => {
  return typeof value === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
};

const isInterval: Check = (value) => {
  const limit = SCHEDULE_INTERVAL_LIMIT;

  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= limit;
};

function scheduleProblem(options: Record<string, unknown>): string | undefined {
  const { repeat, time, weekday, every } = options;

  if (repeat === 'interval') {
    return every === undefined ? '간격(분)을 정해 주세요' : undefined;
  }

  if (time === undefined) {
    return '시각을 정해 주세요';
  }

  if (repeat === 'weekly' && weekday === undefined) {
    return '요일을 정해 주세요';
  }

  return undefined;
}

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

export const OPTION_CHECKS: Record<InputKind, Check> = {
  folder: isFolder,
  subfolder: isSubfolder,
  template: isTemplate,
  rule: isRule,
  program: isText,
  arguments: isArguments,
  outputName: isOutputName,
  extension: isExtension,
  minutes: isMinutes,
  depth: isDepth,
  time: isTime,
  interval: isInterval,
  toggle: isToggle,
  cases: isCases,
  text: isShortText,
  choice: isChoice,
  columns: isColumns,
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
    options: {
      folder: { label: '감시 폴더', input: 'folder' },
      depth: { label: '하위 폴더', input: 'depth', optional: true },
    },
  },
  schedule: {
    label: '예약 실행',
    trigger: true,
    outputs: ['out'],
    options: {
      folder: { label: '대상 폴더', input: 'folder' },
      depth: { label: '하위 폴더', input: 'depth', optional: true },
      repeat: {
        label: '반복',
        input: 'choice',
        choices: { daily: '매일', weekly: '매주', interval: '일정한 간격' },
      },
      weekday: {
        label: '요일',
        input: 'choice',
        optional: true,
        emptyLabel: '요일 고르기',
        choices: {
          '1': '월요일',
          '2': '화요일',
          '3': '수요일',
          '4': '목요일',
          '5': '금요일',
          '6': '토요일',
          '0': '일요일',
        },
        shownWhen: { key: 'repeat', values: ['weekly'] },
      },
      time: {
        label: '시각',
        input: 'time',
        optional: true,
        shownWhen: { key: 'repeat', values: ['daily', 'weekly'] },
      },
      every: {
        label: '간격(분)',
        input: 'interval',
        optional: true,
        shownWhen: { key: 'repeat', values: ['interval'] },
      },
    },
    problem: scheduleProblem,
  },
  manual: {
    label: '직접 실행',
    trigger: true,
    outputs: ['out'],
    options: {},
  },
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
      subfolders: { label: '하위 폴더도 비교', input: 'toggle', optional: true },
    },
  },
  extract: {
    label: '값 추출',
    outputs: ['found', 'missing'],
    options: {
      source: {
        label: '찾을 곳',
        input: 'choice',
        choices: { name: '파일 이름', content: '파일 내용' },
      },
      pattern: { label: '정규식', input: 'text' },
    },
    problem: extractProblem,
  },
  rename: {
    label: '이름 변경',
    outputs: ['out'],
    options: { template: { label: '새 이름', input: 'template' } },
  },
  replaceName: {
    label: '이름 바꾸기',
    outputs: ['out'],
    options: {
      find: { label: '찾을 말', input: 'text', optional: true },
      replace: { label: '바꿀 말', input: 'text', optional: true },
      regex: { label: '찾을 말을 정규식으로 읽기', input: 'toggle', optional: true },
      letterCase: {
        label: '대소문자',
        input: 'choice',
        optional: true,
        choices: { lower: '모두 소문자', upper: '모두 대문자' },
      },
      spaces: {
        label: '공백',
        input: 'choice',
        optional: true,
        choices: { trim: '겹친 공백 정리', underscore: '_로 바꾸기', hyphen: '-로 바꾸기' },
      },
    },
    problem: replaceNameProblem,
  },
  fixExtension: { label: '확장자 바로잡기', outputs: ['out'], options: {} },
  setDate: {
    label: '수정일 바꾸기',
    outputs: ['out'],
    options: {
      basis: {
        label: '바꿀 날짜',
        input: 'choice',
        choices: { now: '지금', name: '파일 이름 속 날짜', taken: '사진을 찍은 날' },
      },
    },
  },
  move: { label: '이동', outputs: ['out'], options: transfer },
  copy: {
    label: '복사',
    outputs: ['out'],
    options: {
      ...transfer,
      keepSource: { label: '원본을 다음 단계로 넘기기', input: 'toggle', optional: true },
    },
  },
  zip: { label: '압축', outputs: ['out'], options: transfer },
  convertEncoding: {
    label: '인코딩 변환',
    outputs: ['out'],
    options: {
      ...transfer,
      encoding: {
        label: '원본 인코딩',
        input: 'choice',
        choices: { auto: '자동', cp949: 'CP949 (EUC-KR)', 'utf-8': 'UTF-8', 'utf-16le': 'UTF-16' },
      },
      newline: {
        label: '줄 바꿈',
        input: 'choice',
        optional: true,
        choices: { lf: 'LF (macOS)', crlf: 'CRLF (Windows)' },
      },
    },
  },
  imageConvert: {
    label: '이미지 변환',
    outputs: ['out'],
    options: {
      ...transfer,
      format: {
        label: '형식',
        input: 'choice',
        choices: { jpeg: 'JPG', png: 'PNG', webp: 'WebP' },
      },
      quality: {
        label: '품질',
        input: 'choice',
        optional: true,
        choices: { high: '높음', normal: '보통', low: '낮음 (용량 작게)' },
      },
    },
  },
  imageResize: {
    label: '이미지 크기',
    outputs: ['out'],
    options: {
      ...transfer,
      longSide: {
        label: '긴 변 줄이기',
        input: 'choice',
        optional: true,
        choices: {
          '4096': '4096px',
          '2560': '2560px',
          '1920': '1920px',
          '1280': '1280px',
          '1024': '1024px',
          '800': '800px',
          '512': '512px',
        },
      },
      rotate: {
        label: '회전',
        input: 'choice',
        optional: true,
        choices: { '90': '오른쪽으로 90도', '180': '180도', '270': '왼쪽으로 90도' },
      },
    },
    problem: imageResizeProblem,
  },
  stripMetadata: { label: '사진 정보 지우기', outputs: ['out'], options: transfer },
  unzip: { label: '해제', outputs: [], options: transfer },
  trash: { label: '휴지통', outputs: [], options: {} },
  notify: {
    label: '알림',
    outputs: ['out'],
    options: { message: { label: '문구', input: 'outputName' } },
  },
  appendRecord: {
    label: '목록에 기록',
    outputs: ['out'],
    options: {
      folder: { label: '기록할 폴더', input: 'folder' },
      name: { label: 'CSV 파일 이름', input: 'outputName' },
      columns: { label: '기록할 열', input: 'columns' },
    },
  },
  open: { label: '열기', outputs: ['out'], options: {} },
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

export function outputsOf({ type, options }: PipelineNode): readonly string[] {
  const { outputs, outputsFrom } = NODE_TYPES[type];

  return outputsFrom?.(options) ?? outputs;
}

const PORT_LABELS: Record<string, string> = {
  out: '다음',
  true: '참',
  false: '거짓',
  [ELSE_PORT]: '그 외',
  duplicate: '중복',
  new: '새 파일',
  found: '찾음',
  missing: '못 찾음',
};

export function portLabel({ options }: PipelineNode, port: string): string {
  const cases = (options.cases ?? []) as SwitchCase[];
  const found = cases.find((candidate) => candidate.id === port);

  return found?.name ?? PORT_LABELS[port];
}

export function keepsSource({ type, options }: PipelineNode): boolean {
  return type === 'copy' && options.keepSource === true;
}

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

export function isShown(node: PipelineNode, field: OptionField): boolean {
  if (field.shownWhen === undefined) {
    return true;
  }

  const current = node.options[field.shownWhen.key];

  return typeof current === 'string' && field.shownWhen.values.includes(current);
}

export function folderTrigger(pipeline: Pipeline): PipelineNode | undefined {
  return pipeline.nodes.find((node) => node.type === 'watch' || node.type === 'schedule');
}

export function watchScope(pipeline: Pipeline): WatchScope {
  const trigger = folderTrigger(pipeline);

  return {
    folder: (trigger?.options.folder as string | undefined) ?? '',
    depth: (trigger?.options.depth as number | undefined) ?? 0,
    destinations: folderOptions(pipeline),
  };
}
