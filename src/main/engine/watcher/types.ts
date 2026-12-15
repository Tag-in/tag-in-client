import type { WatchOptions } from '../../../shared/pipeline/index.ts';

export interface FolderScope extends WatchOptions {
  depth: number;
  destinations: readonly string[];
}

export interface FolderWatcher {
  listFiles(): Promise<string[]>;
  report(path: string): void;
  close(): Promise<void>;
}
