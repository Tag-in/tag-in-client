export const PROVIDER_IDS = ['tagin-free', 'openai', 'anthropic', 'gemini', 'openrouter'] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  keyPrefix: string;
}

export interface AgentSettings {
  provider: ProviderId;
  model: string;
  hasKey: boolean;
}

export interface AgentSettingsChange {
  key?: string | null;
  model?: string;
}

export type ToolStatus = 'running' | 'done' | 'error';

export type AgentEntry =
  | { kind: 'user'; text: string; pipeline?: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; id: string; label: string; status: ToolStatus }
  | { kind: 'error'; text: string }
  | { kind: 'notice'; text: string };

export interface AgentState {
  version: number;
  settings: AgentSettings;
  entries: AgentEntry[];
  busy: boolean;
}
