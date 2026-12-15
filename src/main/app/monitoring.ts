import { join } from 'node:path';
import { app, powerMonitor, shell } from 'electron';
import type { Activity, QueuedJob } from '../../shared/ipc/index.ts';
import type { Library } from '../engine/library/index.ts';
import { createEffects } from './effects.ts';
import { createMonitor, type Monitor } from '../engine/monitor/index.ts';
import { locateResult } from '../engine/result-file/index.ts';
import { openRunLog, type RunLog } from '../engine/run-log/index.ts';
import { ensureDirectory } from '../engine/safe-fs/index.ts';

const REFRESH_DELAY_MS = 100;

export interface Monitoring {
  error?: string;
  activity(pipelineId: string): Activity | undefined;
  start(library: Library): void;
  sync(): Promise<void>;
  disable(pipelineId: string): Promise<void>;
  isPaused(): boolean;
  notificationProblem(): string | undefined;
  setPaused(paused: boolean): Promise<void>;
  onPauseChange(listener: () => void): void;
  queued(): QueuedJob[];
  runs(): Monitor;
  resultPath(runId: number): Promise<string>;
}

function quitAfter(monitor: Monitor, log: RunLog): void {
  let stopping = false;

  app.on('will-quit', (event) => {
    event.preventDefault();

    if (stopping) {
      return;
    }

    stopping = true;

    monitor
      .stop()
      .then(() => log.close())
      .catch((error: unknown) => console.error(error))
      .finally(() => app.exit());
  });
}

function unavailable(error: string): Monitoring {
  function refuse(): never {
    throw new Error(`작업 로그를 열지 못했습니다: ${error}`);
  }

  return {
    error,
    activity: () => undefined,
    start: () => undefined,
    sync: async () => undefined,
    disable: async () => undefined,
    isPaused: () => false,
    notificationProblem: () => undefined,
    setPaused: async () => undefined,
    onPauseChange: () => undefined,
    queued: () => [],
    runs: refuse,
    resultPath: async () => refuse(),
  };
}

export async function openMonitoring(dataDir: string): Promise<Monitoring> {
  let log: RunLog;

  try {
    await ensureDirectory(dataDir);
    log = openRunLog(join(dataDir, 'logs.db'));
  } catch (error) {
    return unavailable((error as Error).message);
  }

  let library: Library | undefined;
  let refreshing = false;
  let paused = false;
  let notificationProblem: string | undefined;
  const pauseListeners = new Set<() => void>();

  function scheduleRefresh(): void {
    if (refreshing) {
      return;
    }

    refreshing = true;

    setTimeout(() => {
      refreshing = false;
      library?.refresh().catch((error: unknown) => console.error(error));
    }, REFRESH_DELAY_MS);
  }

  async function sync(): Promise<void> {
    if (library === undefined) {
      return;
    }

    const { pipelines, allowedFolders } = await library.active();

    await monitor.sync(paused ? [] : pipelines, allowedFolders);
  }

  async function turnOff(pipelineId: string): Promise<void> {
    await library?.setEnabled(pipelineId, false);
    await sync();
  }

  const monitor = createMonitor({
    log,
    dataDir,
    readPipeline: async (id) => library?.pipelines().get(id),
    trash: (path) => shell.trashItem(path),
    onChange: scheduleRefresh,
    effects: createEffects((problem) => {
      notificationProblem = problem;
      scheduleRefresh();
    }),
    onBlocked: (pipelineId) => {
      turnOff(pipelineId).catch((error: unknown) => console.error(error));
    },
    commands: {
      async authorize(options) {
        if (library === undefined) {
          throw new Error('앱이 아직 준비되지 않았습니다');
        }

        return library.authorize(options);
      },
    },
  });

  quitAfter(monitor, log);

  return {
    activity: (pipelineId) => monitor.activity(pipelineId),

    start(opened: Library): void {
      library = opened;

      powerMonitor.on('resume', () => {
        sync()
          .then(() => monitor.rescan())
          .catch((error: unknown) => console.error(error));
      });
      sync().catch((error: unknown) => console.error(error));
    },

    sync,

    disable: (pipelineId) => monitor.disable(pipelineId),

    isPaused: () => paused,

    notificationProblem: () => notificationProblem,

    async setPaused(next: boolean): Promise<void> {
      paused = next;
      scheduleRefresh();

      for (const listener of pauseListeners) {
        listener();
      }

      await sync();
    },

    onPauseChange: (listener) => {
      pauseListeners.add(listener);
    },

    queued: () => monitor.queued(),

    runs: () => monitor,

    resultPath: (runId) => locateResult(runId, log),
  };
}
