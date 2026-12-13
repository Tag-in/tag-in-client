import assert from 'node:assert/strict';
import { setImmediate as nextTick } from 'node:timers/promises';
import { test } from 'node:test';
import type { Pipeline } from '../src/main/engine/pipeline/index.ts';
import { createQueue, reduce } from '../src/main/engine/queue/index.ts';

const pipeline: Pipeline = { schemaVersion: 1, id: 'p', name: 'test', nodes: [], edges: [] };

test('reducer는 인자를 바꾸지 않는다', () => {
  const empty = Object.freeze({ jobs: Object.freeze([]) });

  const added = reduce(empty, { type: 'enqueue', id: 1, pipeline, path: '/a' });
  const started = reduce(added, { type: 'start', id: 1 });

  assert.equal(empty.jobs.length, 0);
  assert.equal(added.jobs[0].status, 'waiting');
  assert.equal(started.jobs[0].status, 'running');
});

test('들어온 순서대로 하나씩 실행하고, 실패해도 다음을 처리한다', async () => {
  const events: string[] = [];
  const queue = createQueue(async (job) => {
    events.push(`start ${job.path}`);
    await nextTick();
    events.push(`end ${job.path}`);

    if (job.path === 'a') {
      throw new Error('boom');
    }

    return { status: 'succeeded' };
  });

  queue.enqueue(pipeline, 'a');
  queue.enqueue(pipeline, 'b');
  await queue.idle();

  queue.enqueue(pipeline, 'c');
  await queue.idle();

  assert.deepEqual(events, ['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  assert.deepEqual(
    queue.getState().jobs.map((job) => [job.status, job.error]),
    [
      ['failed', 'boom'],
      ['succeeded', undefined],
      ['succeeded', undefined],
    ],
  );
});

test('멈추면 실행 중인 항목만 끝내고 대기 항목은 남긴다', async () => {
  const queue = createQueue(async () => {
    await nextTick();

    return { status: 'failed', error: 'reason' };
  });

  queue.enqueue(pipeline, 'a');
  queue.enqueue(pipeline, 'b');
  await queue.stop();

  assert.deepEqual(
    queue.getState().jobs.map((job) => [job.status, job.error]),
    [
      ['failed', 'reason'],
      ['waiting', undefined],
    ],
  );
});
