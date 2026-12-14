import { useSyncExternalStore } from 'react';
import type { Snapshot } from '../shared/ipc/index.ts';

let current: Snapshot | undefined;

const listeners = new Set<() => void>();

function accept(snapshot: Snapshot): void {
  if (current !== undefined && snapshot.version <= current.version) {
    return;
  }

  current = snapshot;

  for (const listener of listeners) {
    listener();
  }
}

let listening = false;

export async function refresh(): Promise<void> {
  if (!listening) {
    listening = true;
    window.tagIn.onSnapshot(accept);
  }

  const snapshot = await window.tagIn.snapshot();

  accept(snapshot);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useSnapshot(): Snapshot | undefined {
  return useSyncExternalStore(subscribe, () => current);
}
