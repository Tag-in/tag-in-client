export type {
  Comparator,
  Field,
  FileFacts,
  MatchRule,
  Port,
  Rule,
} from '../../../shared/condition/index.ts';

export interface Branch {
  port: string;
  operation: string;
  values?: Record<string, string>;
}
