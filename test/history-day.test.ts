import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupByDay } from '../src/renderer/features/history/day.ts';

test('실행을 오늘, 어제, 날짜로 묶는다', () => {
  const today = new Date(2026, 0, 1, 12);
  const at = (year: number, month: number, day: number, hour: number) => ({
    startedAt: new Date(year, month, day, hour).toISOString(),
  });
  const items = [at(2026, 0, 1, 0), at(2025, 11, 31, 23), at(2025, 11, 30, 9)];
  const labels = groupByDay(items, today).map(([label]) => label);

  assert.deepEqual(labels, ['오늘', '어제', '2025년 12월 30일']);
});
