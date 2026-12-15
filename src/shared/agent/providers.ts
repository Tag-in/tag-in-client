import type { ProviderId, ProviderInfo } from './types.ts';

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'tagin-free',
    label: '기본 무료 AI (Tag-in)',
    description:
      '키 없이 바로 씁니다. Tag-in 서버가 무료 AI 여러 곳을 돌려 가며 답합니다. 대화 내용은 Tag-in 서버와 무료 AI 제공사로 가며, 제공사가 품질 개선에 쓸 수 있습니다. 하루 요청 수에 한도가 있습니다.',
    baseUrl: '',
    defaultModel: '',
    needsKey: false,
    isFree: true,
  },
  {
    id: 'openai',
    label: 'OpenAI (내 API 키)',
    description: 'platform.openai.com에서 만든 API 키를 씁니다. 사용량만큼 요금이 나갑니다.',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    needsKey: true,
    isFree: false,
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude (내 API 키)',
    description: 'Claude Console에서 만든 API 키를 씁니다. 사용량만큼 요금이 나갑니다.',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-opus-5-5',
    needsKey: true,
    isFree: false,
  },
  {
    id: 'gemini',
    label: 'Google Gemini (내 API 키)',
    description: 'Google AI Studio에서 만든 API 키를 씁니다.',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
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
