import { DEFAULT_RUNTIME, type RuntimeSettings } from '../../../shared/runtime/index.ts';

let current: RuntimeSettings = DEFAULT_RUNTIME;

export function currentRuntime(): RuntimeSettings {
  return current;
}

export function applyRuntime(settings: RuntimeSettings): void {
  current = settings;
}
