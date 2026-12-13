export type Candidate = (number: number) => string;

export type OnPlace = (path: string) => Promise<void>;

export interface Reservation {
  path: string;
  isSource: boolean;
}
