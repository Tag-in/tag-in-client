export interface FolderScope {
  depth: number;
  destinations: readonly string[];
}

export interface FolderWatcher {
  listFiles(): Promise<string[]>;
  report(path: string): void;
  close(): Promise<void>;
}
