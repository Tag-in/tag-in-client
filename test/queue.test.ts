import assert from 'node:assert/strict';
import { setImmediate as nextTick } from 'node:timers/promises';
import { test } from 'node:test';
import type { Pipeline } from '../src/main/engine/pipeline/index.ts';
import { createQueue, reduce } from '../src/main/engine/queue/index.ts';

const pipeline: Pipeline = { schemaVersion: 1, id: 'p', name: 'test', nodes: [], edges: [] };

test('reducer는 인자를 바꾸지 않는다', () => {
  const empty = Object.freeze({ jobs: Object.freeze([]) });

  const added = reduce(empty, { type: 'enqueue', id: 1, pipeline, path: '/a' });
  const started = reduce(added, { type: 'start', id: 1, startedAt: 10 });

  assert.equal(empty.jobs.length, 0);
  assert.equal(added.jobs[0].status, 'waiting');
  assert.equal(started.jobs[0].status, 'running');
});

test('들어온 순서대로 하나씩 실행하고, 실패해도 다음을 처리한다', async () => {
  const events: string[] = [];
  const queue = createQueue(
    async (job) => {
      events.push(`start ${job.path}`);
      await nextTick();
      events.push(`end ${job.path}`);

      if (job.path === 'a') {
        throw new Error('boom');
      }

      return { status: 'succeeded' };
    },
    undefined,
    undefined,
    1,
  );

  queue.enqueue(pipeline, 'a');
  queue.enqueue(pipeline, 'b');
  await queue.idle();

  queue.enqueue(pipeline, 'c');
  await queue.idle();

  assert.deepEqual(events, ['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  assert.deepEqual(
    queue.getState().jobs.map((job) => [job.status, job.error]),
    [['succeeded', undefined]],
  );
});

test('멈추면 실행 중인 항목만 끝내고 대기 항목은 남긴다', async () => {
  const queue = createQueue(
    async () => {
      await nextTick();

      return { status: 'failed', error: 'reason' };
    },
    undefined,
    undefined,
    1,
  );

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

test('서로 다른 파일은 한도까지 동시에 실행하고 같은 경로는 겹치지 않는다', async () => {
  let running = 0;
  let peak = 0;
  const samePathPeak = new Map<string, number>();
  const live = new Map<string, number>();

  const queue = createQueue(
    async (job) => {
      running += 1;
      peak = Math.max(peak, running);
      live.set(job.path, (live.get(job.path) ?? 0) + 1);
      samePathPeak.set(
        job.path,
        Math.max(samePathPeak.get(job.path) ?? 0, live.get(job.path) ?? 0),
      );

      await nextTick();
      await nextTick();

      running -= 1;
      live.set(job.path, (live.get(job.path) ?? 1) - 1);

      return { status: 'succeeded' };
    },
    undefined,
    undefined,
    2,
  );
  const other = { ...pipeline, id: 'q' };

  queue.enqueue(pipeline, 'a');
  queue.enqueue(other, 'a');
  queue.enqueue(pipeline, 'b');
  queue.enqueue(pipeline, 'c');
  await queue.idle();

  assert.equal(peak, 2);
  assert.equal(samePathPeak.get('a'), 1);
});
