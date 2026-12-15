export function usageLabel(count: number): string {
  if (count === 0) {
    return '사용하는 파이프라인 없음';
  }

  return `파이프라인 ${count}개에서 사용`;
}
