import type { Notice } from './types.ts';

const SHOWN_LIMIT = 3;

export function summarizeNotices(notices: readonly Notice[]): Notice {
  const titles = new Set(notices.map(({ title }) => title));
  const lines = notices.slice(0, SHOWN_LIMIT).map(({ message }) => message);
  const rest = notices.length - lines.length;

  if (rest > 0) {
    lines.push(`외 ${rest}개`);
  }

  const title = titles.size === 1 ? notices[0].title : `알림 ${notices.length}개`;

  return { title, message: lines.join('\n') };
}
