const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

const UNIT_SIZE = 1024;

export function formatBytes(bytes: number): string {
  let size = bytes;
  let unit = 0;

  while (size >= UNIT_SIZE && unit < BYTE_UNITS.length - 1) {
    size /= UNIT_SIZE;
    unit += 1;
  }

  return `${size.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} ${BYTE_UNITS[unit]}`;
}
