export type Candidate = (number: number) => string;

export interface Reservation {
  path: string;
  isSource: boolean;
}
