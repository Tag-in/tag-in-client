import { basename } from 'node:path';
import type { Activity } from '../../../shared/ipc/index.ts';
import { pathKey } from '../path-check/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { createQueue, logStore, resumeQueued, type Job } from '../queue/index.ts';
import { describeFile } from '../run-log/index.ts';
import { RunLimitError, runPipeline, type RunResult } from '../runner/index.ts';
import { startTrigger } from '../trigger/index.ts';
import { reduce } from './reducer.ts';
import type { Monitor, MonitorOptions, ProblemAction, Problems, Session } from './types.ts';

export function createMonitor(options: MonitorOptions): Monitor {
  const { log, dataDir, onChange, onLimit } = options;
  const sessions = new Map<string, Session>();
  const queue = createQueue(runJob, logStore(log), onChange);

  let problems: Problems = {};
  let allowedDirs: readonly string[] = [];
  let tail: Promise<unknown> = Promise.resolve();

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
    dispatch({ type: 'reported', id, message: error.message });
  }

  async function pause(id: string): Promise<void> {
    const session = sessions.get(id);

    sessions.delete(id);
    session?.resumption.abort();
    queue.hold(id);

    await session?.watcher?.close();
  }

  async function runJob(job: Job): Promise<RunResult> {
    try {
      return await runPipeline(job.pipeline, job.path, allowedDirs, log);
    } catch (error) {
      if (error instanceof RunLimitError) {
        const { id } = job.pipeline;

        pause(id).catch((reason: Error) => report(id, reason));
        report(id, error);
        onLimit?.(id);
      }

      throw error;
    }
  }

  async function assertOutsideData(folder: string): Promise<void> {
    const watched = await pathKey(folder);
    const data = await pathKey(dataDir);

    if (watched === data) {
      throw new Error(`앱 데이터 폴더는 감시할 수 없습니다: ${folder}`);
    }
  }

  async function start(pipeline: Pipeline): Promise<void> {
    const { id, nodes } = pipeline;
    const session: Session = {
      definition: JSON.stringify(pipeline),
      resumption: new AbortController(),
    };
    const folder = nodes.find((node) => node.type === 'watch')?.options.folder;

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
      await assertOutsideData(String(folder));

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

        const wanted = new Map(
          pipelines.map((pipeline) => [pipeline.id, JSON.stringify(pipeline)]),
        );
        const stale = [...sessions].filter(([id, { definition }]) => wanted.get(id) !== definition);

        await Promise.all(stale.map(([id]) => pause(id)));

        const added = pipelines.filter((pipeline) => !sessions.has(pipeline.id));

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
        const ids = [...sessions.keys()];

        await Promise.all(ids.map(pause));
        await drained;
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

      return { waiting, running, problem };
    },
  };
}
