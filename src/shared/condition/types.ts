export type Port = 'true' | 'false';

export type Field = 'name' | 'extension' | 'kind' | 'size' | 'createdAt' | 'modifiedAt';

export type Comparator =
  'wildcard' | 'regex' | 'is' | 'atLeast' | 'atMost' | 'withinDays' | 'before' | 'after';

export interface MatchRule {
  op: 'match';
  field: Field;
  cmp: Comparator;
  value: string | number;
}

export type Rule =
  | { op: 'and'; rules: Rule[] }
  | { op: 'or'; rules: Rule[] }
  | { op: 'not'; rule: Rule }
  | { op: 'expression'; source: string }
  | MatchRule;

export interface FileFacts {
  name: string;
  extension: string;
  kind: string;
  folder: string;
  size: number;
  createdAt: Date;
  modifiedAt: Date;
  content?: string;
  takenAt?: Date;
  width?: number;
  height?: number;
}
