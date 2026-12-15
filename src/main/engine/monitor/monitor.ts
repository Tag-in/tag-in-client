import { basename, dirname, join } from 'node:path';
import type { Activity, QueuedJob, UndoOutcome } from '../../../shared/ipc/index.ts';
import { refuseCommand, type CommandHost } from '../actions/index.ts';
import { isWithin, pathKey } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { ApprovalError } from '../program/index.ts';
import { createQueue, logStore, resumeQueued, type Job } from '../queue/index.ts';
import { describeFile } from '../run-log/index.ts';
import { currentRuntime } from '../runtime/index.ts';
import {
  CANCELLED,
  retryRun,
  RunLimitError,
  runPipeline,
  type RunResult,
} from '../runner/index.ts';
import { explainFailure, type Trash } from '../safe-fs/index.ts';
import { startTrigger } from '../trigger/index.ts';
import { watchScope } from '../../../shared/pipeline/index.ts';
import { createVariableStore } from '../variables/index.ts';
import { createWorkLock } from './work-lock.ts';
import { undoRun } from '../undo/index.ts';
import { reduce } from './reducer.ts';
import type { Monitor, MonitorOptions, ProblemAction, Problems, Session } from './types.ts';

export function createMonitor(options: MonitorOptions): Monitor {
  const { log, dataDir, onChange, onBlocked, trash: discard } = options;
  const variableStore = createVariableStore(join(dataDir, 'variables'));
  const quitting = new AbortController();
  const host = options.commands ?? refuseCommand;
  const store = logStore(log);
  const sessions = new Map<string, Session>();
  const queue = createQueue(runJob, store, onChange);

  let problems: Problems = {};
  let allowedDirs: readonly string[] = [];
  let tail: Promise<unknown> = Promise.resolve();
  const workLock = createWorkLock();
  const cancels = new Map<number, () => void>();

  const { exclusive, shared } = workLock;

  function commandsUntil(signal: AbortSignal): CommandHost {
    return { ...host, signal: AbortSignal.any([quitting.signal, signal]) };
  }

  function track(runId: number, cancel: () => void): void {
    cancels.set(runId, cancel);
    onChange?.();
  }

  function forgetFailure(runId: number): void {
    const run = log.findRun(runId);

    if (run) {
      queue.forget(run.pipelineId, run.sourcePath);
    }
  }

  async function undoOne(
    runId: number,
    folders: readonly string[],
    trash: Trash,
  ): Promise<UndoOutcome> {
    try {
      const { notices, error } = await undoRun(runId, folders, log, trash);

      if (error === undefined) {
        forgetFailure(runId);
      }

      return { runId, notices, error };
    } catch (error) {
      return { runId, notices: [], error: explainFailure(error as Error) };
    }
  }

  function serial(task: () => Promise<void>): Promise<void> {
    const result = tail.then(task);

    tail = result.catch(() => undefined);

    return result;
  }

  function dispatch(action: ProblemAction): void {
    const next = reduce(problems, action);

    if (next === problems) {
      return;
    }

    problems = next;
    onChange?.();
  }

  function report(id: string, error: Error): void {
    dispatch({ type: 'reported', id, message: explainFailure(error) });
  }

  async function pause(id: string): Promise<void> {
    const session = sessions.get(id);

    sessions.delete(id);
    session?.resumption.abort();
    queue.hold(id);

    await session?.watcher?.close();
  }

  function runInTurn(job: Job, signal: AbortSignal): Promise<RunResult> {
    const { id, pipeline, path } = job;

    let startedRun: number | undefined;

    function onStart(runId: number): void {
      startedRun = runId;
      track(runId, () => {
        queue.cancel(id).catch((error: Error) => report(pipeline.id, error));
      });
    }

    return new Promise((resolve, reject) => {
      let isStarted = false;

      function skip(): void {
        if (!isStarted) {
          const dropped = store.discard(pipeline, path);

          dropped.then(() => resolve({ status: 'failed', error: CANCELLED }), reject);
        }
      }

      signal.addEventListener('abort', skip, { once: true });

      shared(async () => {
        if (signal.aborted) {
          return;
        }

        isStarted = true;

        const commands = commandsUntil(signal);
        const control = {
          ...options.effects,
          signal,
          onStart,
          variables: variableStore,
          readPipeline: options.readPipeline,
        };

        try {
          resolve(await runPipeline(pipeline, path, allowedDirs, log, discard, commands, control));
        } finally {
          if (startedRun !== undefined) {
            cancels.delete(startedRun);
          }
        }
      }).catch(reject);
    });
  }

  async function runJob(job: Job, signal: AbortSignal): Promise<RunResult> {
    try {
      return await runInTurn(job, signal);
    } catch (error) {
      if (error instanceof RunLimitError || error instanceof ApprovalError) {
        const { id } = job.pipeline;

        pause(id).catch((reason: Error) => report(id, reason));
        report(id, error);
        onBlocked?.(id);
      }

      throw error;
    }
  }

  function dataFolderError(folder: string): Error {
    return new Error(`앱 데이터 폴더의 파일은 처리하지 않습니다: ${folder}`);
  }

  async function assertOutsideData(folder: string, depth: number): Promise<void> {
    let isData = (await pathKey(folder)) === (await pathKey(dataDir));

    if (depth > 0) {
      isData = await isWithin(dataDir, folder);
    }

    if (isData) {
      throw dataFolderError(folder);
    }
  }

  async function assertWatchable(folder: string, depth: number): Promise<void> {
    await assertOutsideData(folder, depth);

    if (depth > 0 && (await isWithin(folder, dataDir))) {
      throw dataFolderError(folder);
    }
  }

  async function start(pipeline: Pipeline): Promise<void> {
    const { id } = pipeline;
    const session: Session = {
      definition: JSON.stringify(pipeline),
      resumption: new AbortController(),
    };
    const { folder, depth } = watchScope(pipeline);

    function isCurrent(): boolean {
      return sessions.get(id) === session;
    }

    function enqueue(saved: Pipeline, path: string): void {
      if (isCurrent()) {
        queue.enqueue(saved, path);
      }
    }

    function onError(error: Error): void {
      report(id, error);
    }

    sessions.set(id, session);
    dispatch({ type: 'cleared', id });

    try {
      await assertWatchable(folder, depth);

      const watcher = await startTrigger(
        pipeline,
        allowedDirs,
        log,
        (path) => enqueue(pipeline, path),
        onError,
      );

      if (!isCurrent()) {
        await watcher.close();

        return;
      }

      session.watcher = watcher;
      resumeQueued(id, log, enqueue, onError, session.resumption.signal).catch(onError);
    } catch (error) {
      if (isCurrent()) {
        sessions.delete(id);
      }

      report(id, error as Error);
    }
  }

  return {
    sync: (pipelines, folders) =>
      serial(async () => {
        allowedDirs = folders;

        const watching = pipelines.filter((pipeline) => watchScope(pipeline).folder !== '');
        const wanted = new Map(watching.map((pipeline) => [pipeline.id, JSON.stringify(pipeline)]));
        const stale = [...sessions].filter(([id, { definition }]) => wanted.get(id) !== definition);

        await Promise.all(stale.map(([id]) => pause(id)));

        const added = watching.filter((pipeline) => !sessions.has(pipeline.id));

        await Promise.all(added.map(start));
      }),

    disable: (id) =>
      serial(async () => {
        await pause(id);

        for (const { path } of log.queuedItems(id)) {
          const file = await describeFile(path);

          log.dropQueued(id, path, file);
        }

        log.forgetWatch(id);
        dispatch({ type: 'cleared', id });
      }),

    rescan: () =>
      serial(async () => {
        for (const [id, session] of sessions) {
          await session.watcher?.rescan().catch((error: Error) => report(id, error));
        }
      }),

    stop: () =>
      serial(async () => {
        const drained = queue.stop();

        quitting.abort();

        const ids = [...sessions.keys()];

        await Promise.all(ids.map(pause));
        await drained;
        await exclusive(async () => undefined);
      }),

    run: (pipeline, paths) =>
      serial(async () => {
        const { runLimit } = currentRuntime();

        if (paths.length > runLimit) {
          throw new Error(`한 번에 ${runLimit}개까지 실행할 수 있습니다: ${paths.length}개`);
        }

        const folders = new Set(paths.map((path) => dirname(path)));
        const { depth } = watchScope(pipeline);

        for (const folder of folders) {
          await assertOutsideData(folder, depth);
        }

        const isSaved = sessions.has(pipeline.id);

        for (const path of paths) {
          queue.enqueue(pipeline, path, isSaved);
        }
      }),

    queued(): QueuedJob[] {
      return queue.getState().jobs.flatMap(({ id, pipeline, path, status, startedAt }) => {
        if (status !== 'waiting' && status !== 'running') {
          return [];
        }

        return [{ id, pipelineId: pipeline.id, path, status, startedAt }];
      });
    },

    async cancel(jobId) {
      await queue.cancel(jobId);
    },

    cancelWaiting: (jobIds) => queue.cancelWaiting(jobIds),

    cancelRun(runId) {
      cancels.get(runId)?.();
    },

    history: (limit, filter) => log.listRuns(limit, filter),

    steps: (runId) => log.stepsOf(runId),

    stats: (days) => log.stats(days),

    retry: (runId, pipelineOf, folders) =>
      exclusive(async () => {
        const run = log.findRun(runId);

        if (!run) {
          throw new Error(`없는 실행 번호입니다: ${runId}`);
        }

        const pipeline = await pipelineOf(run.pipelineId);

        const controller = new AbortController();
        const commands = commandsUntil(controller.signal);
        const control = {
          ...options.effects,
          variables: variableStore,
          readPipeline: options.readPipeline,
          signal: controller.signal,
          onStart: () => track(runId, () => controller.abort(CANCELLED)),
        };

        try {
          const result = await retryRun(runId, pipeline, folders, log, discard, commands, control);

          if (result.status === 'succeeded') {
            forgetFailure(runId);
          }

          return result;
        } finally {
          cancels.delete(runId);
          onChange?.();
        }
      }),

    undo: (runIds, folders, trash) =>
      exclusive(async () => {
        const newestFirst = [...runIds].sort((first, second) => second - first);
        const outcomes: UndoOutcome[] = [];

        for (const runId of newestFirst) {
          outcomes.push(await undoOne(runId, folders, trash));
        }

        onChange?.();

        return outcomes;
      }),

    activity(id: string): Activity {
      const jobs = queue.getState().jobs.filter((job) => job.pipeline.id === id);
      const waiting = jobs.filter((job) => job.status === 'waiting').length;
      const running = jobs.some((job) => job.status === 'running');
      const last = jobs.findLast((job) => job.status === 'succeeded' || job.status === 'failed');

      let problem: string | undefined = problems[id];

      if (problem === undefined && last?.status === 'failed') {
        problem = `${basename(last.path)}: ${last.error}`;
      }

      const lastRun = log.lastRun(id);

      const nextRun = log.scheduleOf(id)?.nextRun;

      return { waiting, running, problem, nextRun, lastRun };
    },
  };
}
