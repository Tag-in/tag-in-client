import type { ZodType } from 'zod';
import type { ProviderId } from '../../../shared/agent/index.ts';

export interface AgentTool {
  name: string;
  label: string;
  description: string;
  input: ZodType;
  run(input: unknown): Promise<unknown>;
}

export interface ToolSpec {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  input: unknown;
}

export interface ToolResult {
  id: string;
  content: string;
  isError: boolean;
}

export interface ModelStep {
  text: string;
  calls: ToolCall[];
}

export interface Conversation {
  addUser(text: string): void;
  step(tools: readonly ToolSpec[], signal?: AbortSignal): Promise<ModelStep>;
  addResults(results: readonly ToolResult[]): void;
}

export interface Connection {
  provider: ProviderId;
  model: string;
  key?: string;
}

export type Fetcher = typeof fetch;
