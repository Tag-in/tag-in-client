import type { Readable } from 'node:stream';

export type Candidate = (number: number) => string;

export type OnPlace = (path: string, content?: string) => Promise<void>;

export type Trash = (path: string) => Promise<void>;

export type ReadContent = () => Promise<Readable>;

export interface FolderItem {
  path: string;
  open?: ReadContent;
}

export interface Reservation {
  path: string;
  isSource: boolean;
}
