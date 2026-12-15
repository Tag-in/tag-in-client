import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cronProblem, nextCronTime, parseCron } from '../src/shared/cron/index.ts';

function nextOf(text: string, after: Date): Date {
  return nextCronTime(parseCron(text), after);
}

test('분과 시를 지정하면 다음 해당 시각을 찾는다', () => {
  const from = new Date(2026, 11, 15, 8, 0);

  assert.deepEqual(nextOf('30 9 * * *', from), new Date(2026, 11, 15, 9, 30));
  assert.deepEqual(
    nextOf('30 9 * * *', new Date(2026, 11, 15, 9, 30)),
    new Date(2026, 11, 16, 9, 30),
  );
});

test('간격, 범위, 목록을 쓸 수 있다', () => {
  const from = new Date(2026, 11, 15, 8, 7);

  assert.deepEqual(nextOf('*/15 * * * *', from), new Date(2026, 11, 15, 8, 15));
  assert.deepEqual(nextOf('0 9-17/4 * * *', from), new Date(2026, 11, 15, 9, 0));
  assert.deepEqual(nextOf('5,40 8 * * *', from), new Date(2026, 11, 15, 8, 40));
});

test('요일은 0과 7이 모두 일요일이다', () => {
  const tuesday = new Date(2026, 11, 15, 12, 0);

  assert.deepEqual(nextOf('0 7 * * 0', tuesday), new Date(2026, 11, 20, 7, 0));
  assert.deepEqual(nextOf('0 7 * * 7', tuesday), new Date(2026, 11, 20, 7, 0));
});

test('일과 요일을 둘 다 지정하면 어느 쪽이든 맞으면 실행한다', () => {
  const from = new Date(2026, 11, 15, 12, 0);

  assert.deepEqual(nextOf('0 7 20 * 1', from), new Date(2026, 11, 20, 7, 0));
  assert.deepEqual(nextOf('0 7 25 * 1', from), new Date(2026, 11, 21, 7, 0));
});

test('2월 29일은 윤년까지 건너뛴다', () => {
  assert.deepEqual(nextOf('0 0 29 2 *', new Date(2026, 11, 15)), new Date(2028, 1, 29, 0, 0));
});

test('잘못된 cron식은 이유를 알려 준다', () => {
  assert.match(String(cronProblem('* * * *')), /다섯 칸/);
  assert.match(String(cronProblem('60 * * * *')), /분/);
  assert.match(String(cronProblem('* 24 * * *')), /시/);
  assert.match(String(cronProblem('* * 0 * *')), /일/);
  assert.match(String(cronProblem('* * * 13 *')), /월/);
  assert.match(String(cronProblem('* * * * 8')), /요일/);
  assert.match(String(cronProblem('*/0 * * * *')), /분/);
  assert.match(String(cronProblem('5-1 * * * *')), /거꾸로/);
  assert.match(String(cronProblem('a * * * *')), /숫자/);
  assert.equal(cronProblem('0 9 * * 1-5'), undefined);
});
