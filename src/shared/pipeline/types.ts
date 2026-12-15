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

export interface Pipeline {
  schemaVersion: 1;
  id: string;
  name: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
}

export type Check = (value: unknown) => boolean;

export type InputKind =
  | 'folder'
  | 'subfolder'
  | 'template'
  | 'rule'
  | 'program'
  | 'arguments'
  | 'outputName'
  | 'extension'
  | 'minutes'
  | 'depth'
  | 'toggle';

export interface OptionField {
  label: string;
  input: InputKind;
  optional?: true;
}

export interface NodeType {
  label: string;
  trigger?: true;
  outputs: readonly string[];
  options: Record<string, OptionField>;
  problem?: (options: Record<string, unknown>) => string | undefined;
}

export interface WatchScope {
  folder: string;
  depth: number;
  destinations: string[];
}
