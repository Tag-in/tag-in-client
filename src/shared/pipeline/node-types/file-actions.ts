import type { NodeType, OptionField } from '../types.ts';
import { imageResizeProblem, replaceNameProblem } from './problems.ts';

const transfer: Record<string, OptionField> = {
  folder: { label: '대상 폴더', input: 'folder' },
  subfolder: { label: '하위 폴더', input: 'subfolder', optional: true },
};

const archive: Record<string, OptionField> = {
  ...transfer,
  password: { label: 'ZIP 비밀번호', input: 'password', optional: true },
};

const moveOrCopy: Record<string, OptionField> = {
  ...transfer,
  collision: {
    label: '같은 이름이 있을 때',
    input: 'choice',
    optional: true,
    emptyLabel: '자동 번호 추가',
    choices: { skip: '건너뛰고 실행 종료', error: '오류 처리' },
  },
  createFolder: { label: '대상 폴더 자동 생성', input: 'toggle', optional: true },
  preservePath: { label: '감시 폴더 기준 상대 경로 보존', input: 'toggle', optional: true },
};

export const FILE_ACTION_TYPES: Record<string, NodeType> = {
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
      rules: { label: '추가 규칙', input: 'nameRules', optional: true },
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
  move: { label: '이동', outputs: ['out'], options: moveOrCopy },
  copy: {
    label: '복사',
    outputs: ['out'],
    options: {
      ...moveOrCopy,
      keepSource: { label: '원본을 다음 단계로 넘기기', input: 'toggle', optional: true },
    },
  },
  zip: {
    label: '압축',
    outputs: ['out'],
    options: {
      ...archive,
      level: {
        label: '압축 수준',
        input: 'choice',
        optional: true,
        emptyLabel: '기본값',
        choices: { store: '무압축', fast: '빠르게', normal: '일반', maximum: '최대' },
      },
    },
  },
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
      qualityValue: {
        label: '품질 숫자 (정하면 위 선택보다 우선)',
        input: 'integer',
        optional: true,
        range: [1, 100],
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
      width: { label: '가로 px', input: 'integer', optional: true, range: [1, 16384] },
      height: { label: '세로 px', input: 'integer', optional: true, range: [1, 16384] },
      fit: {
        label: '가로·세로가 모두 있을 때',
        input: 'choice',
        optional: true,
        emptyLabel: '비율을 지켜 안에 맞춤',
        choices: { cover: '정확한 크기로 자르기' },
      },
      percent: { label: '퍼센트로 줄이기', input: 'integer', optional: true, range: [1, 99] },
      skipIfSmaller: {
        label: '이미 작으면 건너뛰고 실행 종료',
        input: 'toggle',
        optional: true,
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
  stripMetadata: {
    label: '사진 정보 지우기',
    outputs: ['out'],
    options: {
      ...transfer,
      erase: {
        label: '지울 정보',
        input: 'choice',
        optional: true,
        emptyLabel: '모두 지우기',
        choices: { location: '위치 정보만' },
      },
    },
  },
  unzip: { label: '해제', outputs: ['out'], options: archive },
  trash: {
    label: '휴지통',
    outputs: [],
    options: {
      only: { label: '이 조건에 맞는 파일만 버리기', input: 'rule', optional: true },
      otherwise: {
        label: '조건에 맞지 않을 때',
        input: 'choice',
        optional: true,
        emptyLabel: '건너뛰고 실행 종료',
        choices: { error: '오류 처리' },
      },
    },
  },
};
