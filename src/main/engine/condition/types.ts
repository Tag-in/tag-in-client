export type { Comparator, Field, MatchRule, Port, Rule } from '../../../shared/condition/index.ts';

export interface FileFacts {
  name: string;
  extension: string;
  kind: string;
  size: number;
  createdAt: Date;
  modifiedAt: Date;
}
