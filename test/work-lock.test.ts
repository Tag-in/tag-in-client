import assert from 'node:assert/strict';
import { setImmediate as nextTick } from 'node:timers/promises';
import { test } from 'node:test';
import { createWorkLock } from '../src/main/engine/monitor/work-lock.ts';

test('공유 작업은 함께 돌고 단독 작업은 앞선 공유 작업이 끝난 뒤 혼자 돈다', async () => {
  const lock = createWorkLock();
  const events: string[] = [];

  function work(name: string) {
    return async () => {
      events.push(`start ${name}`);
      await nextTick();
      await nextTick();
      events.push(`end ${name}`);
    };
  }

  const first = lock.shared(work('a'));
  const second = lock.shared(work('b'));
  const alone = lock.exclusive(work('x'));
  const after = lock.shared(work('c'));

  await Promise.all([first, second, alone, after]);

  assert.deepEqual(events, [
    'start a',
    'start b',
    'end a',
    'end b',
    'start x',
    'end x',
    'start c',
    'end c',
  ]);
});

test('단독 작업이 실패해도 다음 작업은 실행한다', async () => {
  const lock = createWorkLock();

  await assert.rejects(lock.exclusive(async () => Promise.reject(new Error('boom'))));
  assert.equal(await lock.shared(async () => 'ok'), 'ok');
});
