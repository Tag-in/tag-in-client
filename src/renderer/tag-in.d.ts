import type { TagInApi } from '../shared/ipc/index.ts';

declare global {
  interface Window {
    tagIn: TagInApi;
  }
}
