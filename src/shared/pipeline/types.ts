import type { Rule } from '../condition/index.ts';

export interface PipelineNode {
  id: string;
  type: string;
  options: Record<string, unknown>;
  position: { x: number; y: number };
}

export interface PipelineEdge {
  from: string;
  fromPort: string;
  to: string;
}

export interface PipelineSettings {
  maxIterations?: number;
  maxDepth?: number;
  maxSeconds?: number;
}

export type VariableKind = 'number' | 'text' | 'bool' | 'list' | 'map';

export interface VariableDeclaration {
  type: VariableKind;
  initial: unknown;
  persistent?: boolean;
}

export interface Pipeline {
  schemaVersion: 1;
  id: string;
  name: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  settings?: PipelineSettings;
  variables?: Record<string, VariableDeclaration>;
}

export type Check = (value: unknown, field?: OptionField) => boolean;

export type InputKind =
  | 'folder'
  | 'folders'
  | 'subfolder'
  | 'template'
  | 'expression'
  | 'variable'
  | 'rule'
  | 'program'
  | 'arguments'
  | 'outputName'
  | 'extension'
  | 'minutes'
  | 'integer'
  | 'patterns'
  | 'depth'
  | 'time'
  | 'interval'
  | 'seconds'
  | 'retry'
  | 'toggle'
  | 'cases'
  | 'nameRules'
  | 'text'
  | 'password'
  | 'choice'
  | 'parameters'
  | 'callArguments'
  | 'pipeline'
  | 'columns';

export interface OptionField {
  label: string;
  input: InputKind;
  optional?: true;
  choices?: Record<string, string>;
  emptyLabel?: string;
  range?: readonly [number, number];
  shownWhen?: { key: string; values: readonly string[] };
}

export interface NodeType {
  label: string;
  trigger?: true;
  outputs: readonly string[];
  outputsFrom?: (options: Record<string, unknown>) => string[];
  options: Record<string, OptionField>;
  problem?: (options: Record<string, unknown>) => string | undefined;
}

export interface SwitchCase {
  id: string;
  name: string;
  rule: Rule;
}

export interface WatchOptions {
  patterns?: readonly string[];
  caseSensitive?: boolean;
  stableMs?: number;
  event?: 'add' | 'change' | 'both';
}

export interface WatchScope extends WatchOptions {
  folder: string;
  depth: number;
  destinations: string[];
}
