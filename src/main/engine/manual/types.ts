export interface SkippedPath {
  path: string;
  reason: string;
}

export interface Collected {
  files: string[];
  outsideFolders: string[];
  skipped: SkippedPath[];
}
