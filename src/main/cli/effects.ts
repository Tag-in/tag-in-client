import type { Effects } from '../engine/runner/index.ts';

export const terminalEffects: Effects = {
  notify: (title, message) => console.log(`알림을 건너뜁니다: ${title}: ${message}`),
  reveal: (path) => console.log(`열기를 건너뜁니다: ${path}`),
};
