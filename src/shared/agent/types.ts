export const PROVIDER_IDS = ['tagin-free', 'openai', 'anthropic', 'gemini'] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  description: string;
  baseUrl: string;
  defaultModel: string;
  needsKey: boolean;
  isFree: boolean;
}

export interface AgentSettings {
  provider: ProviderId;
  model: string;
  hasKey: boolean;
}

export interface AgentSettingsChange {
  provider: ProviderId;
  model: string;
  key?: string | null;
}

export type ToolStatus = 'running' | 'done' | 'error';

export type AgentEntry =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; id: string; label: string; status: ToolStatus }
  | { kind: 'error'; text: string };

export interface AgentState {
  version: number;
  settings: AgentSettings;
  entries: AgentEntry[];
  busy: boolean;
}
