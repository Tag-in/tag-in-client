import { jsonText, toText } from '../format.ts';
import { problem, type FunctionSpec } from '../types.ts';

const NUMBER_TEXT = /^-?\d+(\.\d+)?$/;

export const CONVERT_FUNCTIONS: Record<string, FunctionSpec> = {
  number: {
    params: ['any'],
    optional: 0,
    returns: 'number',
    run: (args) => {
      const [value] = args;

      if (typeof value === 'number') {
        return value;
      }

      if (typeof value === 'string' && NUMBER_TEXT.test(value.trim())) {
        return Number(value.trim());
      }

      throw problem('type', '숫자로 바꿀 수 없는 값입니다');
    },
  },
  text: {
    params: ['any'],
    optional: 0,
    returns: 'text',
    run: (args) => {
      const [value] = args;

      if (Array.isArray(value) || value instanceof Map) {
        return jsonText(value);
      }

      return toText(value);
    },
  },
  bool: {
    params: ['any'],
    optional: 0,
    returns: 'boolean',
    run: (args) => {
      const [value] = args;

      if (typeof value === 'boolean') {
        return value;
      }

      if (value === 'true' || value === 1) {
        return true;
      }

      if (value === 'false' || value === 0) {
        return false;
      }

      throw problem('type', '참/거짓으로 바꿀 수 없는 값입니다');
    },
  },
};
