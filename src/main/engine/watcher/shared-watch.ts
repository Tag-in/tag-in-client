import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { watch, type FSWatcher } from 'chokidar';
import type { Stats } from 'node:fs';

const ARM_DELAY_MS = 500;

export interface Listener {
  onAdd(path: string, stats?: Stats): void;
  onError(error: Error): void;
}

export interface Subscription {
  ready: Promise<unknown>;
  leave(): Promise<void>;
}

interface SharedWatch {
  watcher: FSWatcher;
  listeners: Set<Listener>;
  ready: Promise<unknown>;
}

const sharedWatches = new Map<string, SharedWatch>();

async function arm(watcher: FSWatcher): Promise<void> {
  await once(watcher, 'ready');
  await delay(ARM_DELAY_MS);
}

function open(location: string): SharedWatch {
  const watcher = watch(location, {
    alwaysStat: true,
    atomic: false,
    depth: 0,
    followSymlinks: false,
    ignoreInitial: true,
  });
  const listeners = new Set<Listener>();

  watcher.on('add', (path, stats) => {
    for (const listener of listeners) {
      listener.onAdd(path, stats);
    }
  });
  watcher.on('error', (error) => {
    for (const listener of listeners) {
      listener.onError(error as Error);
    }
  });

  return { watcher, listeners, ready: arm(watcher) };
}

export function subscribe(location: string, listener: Listener): Subscription {
  const shared = sharedWatches.get(location) ?? open(location);

  sharedWatches.set(location, shared);
  shared.listeners.add(listener);

  return {
    ready: shared.ready,

    async leave(): Promise<void> {
      const removed = shared.listeners.delete(listener);

      if (removed && shared.listeners.size === 0) {
        sharedWatches.delete(location);
        await shared.watcher.close();
      }
    },
  };
}
