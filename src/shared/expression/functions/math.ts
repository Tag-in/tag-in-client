import { problem, type FunctionSpec } from '../types.ts';

const ROUND_DIGITS_LIMIT = 10;

export const MATH_FUNCTIONS: Record<string, FunctionSpec> = {
  abs: {
    params: ['number'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [value] = args as number[];

      return Math.abs(value);
    },
  },
  round: {
    params: ['number', 'number'],
    optional: 1,
    returns: 'number',
    run: (args) => {
      const [value, digits = 0] = args as number[];

      if (!Number.isInteger(digits) || digits < 0 || digits > ROUND_DIGITS_LIMIT) {
        throw problem('range', `자릿수는 0부터 ${ROUND_DIGITS_LIMIT} 사이의 정수여야 합니다`);
      }

      const scale = 10 ** digits;
      const rounded = Math.round(Math.abs(value) * scale) / scale;

      return Math.sign(value) * rounded;
    },
  },
  floor: {
    params: ['number'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [value] = args as number[];

      return Math.floor(value);
    },
  },
  ceil: {
    params: ['number'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [value] = args as number[];

      return Math.ceil(value);
    },
  },
  min: {
    params: ['number', 'number'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [first, second] = args as number[];

      return Math.min(first, second);
    },
  },
  max: {
    params: ['number', 'number'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [first, second] = args as number[];

      return Math.max(first, second);
    },
  },
  clamp: {
    params: ['number', 'number', 'number'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [value, low, high] = args as number[];

      if (low > high) {
        throw problem('range', '아래 한계가 위 한계보다 클 수 없습니다');
      }

      return Math.min(Math.max(value, low), high);
    },
  },
};
