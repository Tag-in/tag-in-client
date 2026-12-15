import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { watch, type FSWatcher } from 'chokidar';
import { isPrivateFolder } from './folder-filter.ts';
import type { Stats } from 'node:fs';

const ARM_DELAY_MS = 500;

export interface Listener {
  onFile(event: 'add' | 'change', path: string, stats?: Stats): void;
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

function open(location: string, depth: number): SharedWatch {
  const watcher = watch(location, {
    alwaysStat: true,
    atomic: false,
    depth,
    followSymlinks: false,
    ignored(path, stats): boolean {
      const isInner = path !== location && stats?.isDirectory() === true;

      return isInner && isPrivateFolder(path);
    },
    ignorePermissionErrors: depth > 0,
    ignoreInitial: true,
  });
  const listeners = new Set<Listener>();

  for (const event of ['add', 'change'] as const) {
    watcher.on(event, (path, stats) => {
      for (const listener of listeners) {
        listener.onFile(event, path, stats);
      }
    });
  }

  watcher.on('error', (error) => {
    for (const listener of listeners) {
      listener.onError(error as Error);
    }
  });

  return { watcher, listeners, ready: arm(watcher) };
}

export function subscribe(location: string, depth: number, listener: Listener): Subscription {
  const key = `${depth}:${location}`;
  const shared = sharedWatches.get(key) ?? open(location, depth);

  sharedWatches.set(key, shared);
  shared.listeners.add(listener);

  return {
    ready: shared.ready,

    async leave(): Promise<void> {
      const removed = shared.listeners.delete(listener);

      if (removed && shared.listeners.size === 0) {
        sharedWatches.delete(key);
        await shared.watcher.close();
      }
    },
  };
}
