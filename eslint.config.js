import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import noFsWrite from './eslint-rules/no-fs-write.js';

export default defineConfig(
  { ignores: ['dist/', 'out/'] },
  tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    // 파일을 바꾸는 코드는 safe-fs에만 둔다. 테스트는 픽스처를 직접 만든다.
    ignores: ['src/main/engine/safe-fs.ts', 'src/main/engine/safe-fs/**', 'src/**/*.test.ts'],
    plugins: { local: { rules: { 'no-fs-write': noFsWrite } } },
    rules: { 'local/no-fs-write': 'error' },
  },
);
