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

export interface NodeType {
  trigger?: true;
  outputs: readonly string[];
  required: Record<string, Check>;
  optional?: Record<string, Check>;
}
