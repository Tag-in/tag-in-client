import { useSyncExternalStore } from 'react';
import type { AgentState } from '../../../shared/agent/index.ts';

let current: AgentState | undefined;

let listening = false;

const listeners = new Set<() => void>();

function accept(state: AgentState): void {
  if (current !== undefined && state.version < current.version) {
    return;
  }

  current = state;

  for (const listener of listeners) {
    listener();
  }
}

export async function refreshAgent(): Promise<void> {
  if (!listening) {
    listening = true;
    window.tagIn.onAgentState(accept);
  }

  const state = await window.tagIn.agentState();

  accept(state);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useAgentState(): AgentState | undefined {
  return useSyncExternalStore(subscribe, () => current);
}
