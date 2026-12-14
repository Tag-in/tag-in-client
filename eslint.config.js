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

const NODE = '^node:';

const ELECTRON = '^electron($|/)';

function layers(names) {
  return `^\\.{1,2}/(.*/)?(${names})(/|$)`;
}

function forbidImports(files, regexes) {
  const patterns = regexes.map((regex) => ({ regex }));

  return { files: [files], rules: { 'no-restricted-imports': ['error', { patterns }] } };
}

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
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/main/engine/safe-fs/**', 'src/**/*.test.ts'],
    rules: { 'local/no-fs-write': 'error' },
  },

  {
    files: ['**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  forbidImports('src/shared/**/*.ts', [NODE, ELECTRON, layers('main|preload|renderer')]),
  forbidImports('src/preload/**/*.ts', [NODE, layers('main|renderer')]),
  forbidImports('src/renderer/**/*.{ts,tsx}', [NODE, ELECTRON, layers('main|preload')]),
  forbidImports('src/main/**/*.ts', [layers('preload|renderer')]),
  forbidImports('src/main/engine/**/*.ts', [ELECTRON, layers('preload|renderer|app|cli')]),
);
