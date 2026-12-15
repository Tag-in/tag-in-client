import assert from 'node:assert/strict';
import { setImmediate as nextTick } from 'node:timers/promises';
import { test } from 'node:test';
import { isHeavy, withHeavySlot } from '../src/main/engine/runner/heavy-gate.ts';
import { applyRuntime } from '../src/main/engine/runtime/index.ts';
import { DEFAULT_RUNTIME } from '../src/shared/runtime/index.ts';

async function peakOf(limit: number, count: number): Promise<number> {
  applyRuntime({ ...DEFAULT_RUNTIME, heavyLimit: limit });

  let running = 0;
  let peak = 0;

  const tasks = Array.from({ length: count }, () =>
    withHeavySlot(undefined, async () => {
      running += 1;
      peak = Math.max(peak, running);

      await nextTick();

      running -= 1;
    }),
  );

  await Promise.all(tasks);
  applyRuntime(DEFAULT_RUNTIME);

  return peak;
}

test('무거운 작업은 설정한 수까지만 동시에 실행한다', async () => {
  assert.equal(await peakOf(1, 4), 1);
  assert.equal(await peakOf(3, 6), 3);
});

test('기다리다 취소하면 슬롯을 받지 않고 실행 중 작업은 영향을 받지 않는다', async () => {
  const controller = new AbortController();
  const holder = withHeavySlot(undefined, () => nextTick());
  const waiting = withHeavySlot(controller.signal, async () => 'ran');

  controller.abort();

  await assert.rejects(waiting);
  await holder;
  assert.equal(await withHeavySlot(undefined, async () => 'free'), 'free');
});

test('압축·변환·명령은 무겁고 이동·이름 변경은 가볍다', () => {
  assert.equal(isHeavy('zip'), true);
  assert.equal(isHeavy('command'), true);
  assert.equal(isHeavy('move'), false);
  assert.equal(isHeavy('rename'), false);
});
