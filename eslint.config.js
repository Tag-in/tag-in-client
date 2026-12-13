import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import noComments from './eslint-rules/no-comments.js';
import noFsWrite from './eslint-rules/no-fs-write.js';

const local = {
  rules: {
    'no-comments': noComments,
    'no-fs-write': noFsWrite,
  },
};

export default defineConfig(
  { ignores: ['dist/', 'out/'] },

  tseslint.configs.recommended,

  {
    linterOptions: { noInlineConfig: true },
    plugins: { local },
    rules: {
      curly: ['error', 'all'],
      'id-length': ['error', { min: 2, properties: 'never', exceptions: ['_'] }],
      'local/no-comments': 'error',
      'no-nested-ternary': 'error',
      'no-sequences': ['error', { allowInParentheses: false }],
    },
  },

  {
    files: ['src/**/*.ts'],
    ignores: ['src/main/engine/safe-fs.ts', 'src/main/engine/safe-fs/**', 'src/**/*.test.ts'],
    rules: { 'local/no-fs-write': 'error' },
  },

  {
    files: ['src/main/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: ['electron'], patterns: ['electron/*'] }],
    },
  },
);
