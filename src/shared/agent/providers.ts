import type { ProviderId, ProviderInfo } from './types.ts';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1';

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'openrouter-free',
    label: 'OpenRouter 무료 모델',
    description:
      'openrouter.ai에서 카드 등록 없이 받은 키로 무료 모델을 씁니다. 한 모델이 바쁘면 다른 무료 모델로 넘어갑니다. 하루 호출 수에 한도가 있습니다.',
    baseUrl: OPENROUTER_URL,
    defaultModel: '',
    needsKey: true,
    isFree: true,
  },
  {
    id: 'ollama',
    label: '내 PC의 로컬 모델 (Ollama)',
    description:
      'ollama.com에서 Ollama를 설치하고 도구 호출을 지원하는 모델을 받아 두면 키와 비용 없이 씁니다.',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen3',
    needsKey: false,
    isFree: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    description: 'platform.openai.com에서 만든 API 키를 씁니다. 사용량만큼 요금이 나갑니다.',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    needsKey: true,
    isFree: false,
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    description: 'Claude Console에서 만든 API 키를 씁니다. 사용량만큼 요금이 나갑니다.',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-opus-5-5',
    needsKey: true,
    isFree: false,
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    description: 'Google AI Studio에서 만든 API 키를 씁니다.',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    needsKey: true,
    isFree: false,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter 유료 모델',
    description: 'OpenRouter 키로 원하는 모델을 골라 씁니다. 사용량만큼 요금이 나갑니다.',
    baseUrl: OPENROUTER_URL,
    defaultModel: 'openai/gpt-4.1-mini',
    needsKey: true,
    isFree: false,
  },
];

export function providerOf(id: ProviderId): ProviderInfo {
  const found = PROVIDERS.find((provider) => provider.id === id);

  if (found === undefined) {
    throw new Error(`모르는 AI 연결입니다: ${id}`);
  }

  return found;
}
