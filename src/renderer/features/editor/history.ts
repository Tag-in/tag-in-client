import type { Pipeline } from '../../../shared/pipeline/index.ts';

const LIMIT = 100;

export interface History {
  past: Pipeline[];
  present: Pipeline;
  future: Pipeline[];
  group?: unknown;
}

export function startHistory(pipeline: Pipeline): History {
  return { past: [], present: pipeline, future: [] };
}

export function record(history: History, next: Pipeline, group?: unknown): History {
  if (JSON.stringify(next) === JSON.stringify(history.present)) {
    return history;
  }

  if (group !== undefined && group === history.group) {
    return { ...history, present: next };
  }

  const past = [...history.past, history.present].slice(-LIMIT);

  return { past, present: next, future: [], group };
}

export function endGroup(history: History): History {
  return { ...history, group: undefined };
}

export function undo(history: History): History {
  const previous = history.past.at(-1);

  if (previous === undefined) {
    return history;
  }

  const past = history.past.slice(0, -1);
  const future = [history.present, ...history.future];

  return { past, present: previous, future };
}

export function redo(history: History): History {
  const [next, ...future] = history.future;

  if (next === undefined) {
    return history;
  }

  const past = [...history.past, history.present];

  return { past, present: next, future };
}
