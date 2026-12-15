import { relatedPipeline } from './related-pipeline.ts';
import { dirname } from 'node:path';
import { realpathNative } from '../engine/path-check/index.ts';
import { readPipeline } from '../engine/pipeline/index.ts';
import { createQueue, logStore, resumeQueued, type Job } from '../engine/queue/index.ts';
import { openRunLog, type RunLog } from '../engine/run-log/index.ts';
import { RunLimitError, runPipeline, type RunResult } from '../engine/runner/index.ts';
import { startTrigger } from '../engine/trigger/index.ts';
import { assertNoCommand } from './assert-no-command.ts';
import { terminalEffects } from './effects.ts';
import { moveToTrash } from './trash.ts';
import type { RunOptions } from './types.ts';

async function assertDatabaseOutside(folder: string, databasePath: string): Promise<void> {
  const watched = await realpathNative(folder);
  const databaseFolder = await realpathNative(dirname(databasePath));

  if (databaseFolder === watched) {
    throw new Error(`로그 파일은 감시 폴더 밖에 두어야 합니다: ${databasePath}`);
  }
}

async function runJob(
  job: Job,
  allowedDirs: string[],
  log: RunLog,
  pipelinePath: string,
): Promise<RunResult> {
  console.log(`시작: ${job.path}`);

  const result = await runPipeline(
    job.pipeline,
    job.path,
    allowedDirs,
    log,
    moveToTrash,
    undefined,
    { ...terminalEffects, readPipeline: relatedPipeline(pipelinePath) },
  );

  if (result.status === 'succeeded') {
    console.log(`성공: ${job.path}`);
  } else {
    console.error(`실패: ${job.path}: ${result.error}`);
  }

  return result;
}

function reportError(error: Error): void {
  console.error(`오류: ${error.message}`);
}

export async function runCli(options: RunOptions): Promise<void> {
  const { pipelinePath, allowedDirs, databasePath } = options;
  const pipeline = await readPipeline(pipelinePath);

  assertNoCommand(pipeline);

  const trigger = pipeline.nodes.find((node) => node.type === 'watch');
  const folder = trigger?.options.folder as string;

  if (trigger === undefined) {
    throw new Error(`감시 트리거가 없는 파이프라인은 run으로 실행할 수 없습니다: ${pipeline.name}`);
  }

  await assertDatabaseOutside(folder, databasePath);

  const log = openRunLog(databasePath);
  let stopping = false;

  const queue = createQueue(async (job) => {
    try {
      return await runJob(job, allowedDirs, log, pipelinePath);
    } catch (error) {
      reportError(error as Error);

      if (error instanceof RunLimitError) {
        console.error('파이프라인을 끄고 종료합니다.');
        process.exitCode = 1;
        shutdown();
      }

      throw error;
    }
  }, logStore(log));
  const resumption = new AbortController();
  const resuming = resumeQueued(
    pipeline.id,
    log,
    (saved, path) => queue.enqueue(saved, path),
    reportError,
    resumption.signal,
  ).catch(reportError);
  const watching = startTrigger(
    pipeline,
    allowedDirs,
    log,
    (path) => queue.enqueue(pipeline, path),
    reportError,
  );

  async function stop(): Promise<void> {
    resumption.abort();

    const drained = queue.stop();
    const watcher = await watching;

    await watcher.close();
    await drained;
    await resuming;
    log.close();
  }

  function shutdown(): void {
    if (stopping) {
      return;
    }

    stopping = true;
    stop().catch(reportError);
  }

  try {
    await watching;
  } catch (error) {
    resumption.abort();
    await queue.stop();
    await resuming;
    log.close();

    throw error;
  }

  function interrupt(): void {
    console.log('처리 중인 파일을 마치고 종료합니다. 한 번 더 누르면 바로 종료합니다.');
    shutdown();
  }

  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  console.log(`감시 시작: ${folder}`);
}
