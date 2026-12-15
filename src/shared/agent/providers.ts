import type { ProviderId, ProviderInfo } from './types.ts';

export const FREE_PROVIDER: ProviderInfo = {
  id: 'tagin-free',
  label: '기본 AI',
  baseUrl: '',
  defaultModel: '',
  keyPrefix: '',
};

export const KEY_PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-opus-5-5',
    keyPrefix: 'sk-ant-',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4.1-mini',
    keyPrefix: 'sk-or-',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    keyPrefix: 'AIza',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    keyPrefix: 'sk-',
  },
];

export function providerOf(id: ProviderId): ProviderInfo {
  const found = [FREE_PROVIDER, ...KEY_PROVIDERS].find((provider) => provider.id === id);

  if (found === undefined) {
    throw new Error(`모르는 AI 연결입니다: ${id}`);
  }

  return found;
}

export function providerOfKey(key: string): ProviderInfo | undefined {
  const trimmed = key.trim();

  return KEY_PROVIDERS.find((provider) => trimmed.startsWith(provider.keyPrefix));
}
