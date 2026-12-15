import { providerOf } from '../../../shared/agent/index.ts';
import { anthropicConversation } from './anthropic.ts';
import { openAiConversation } from './openai.ts';
import type { Connection, Conversation, Fetcher } from './types.ts';

export interface ConnectOptions {
  system: string;
  relayUrl: string;
  fetcher?: Fetcher;
}

const RELAY_MODEL = 'auto';

export function openConversation(connection: Connection, options: ConnectOptions): Conversation {
  const provider = providerOf(connection.provider);
  const { system, fetcher } = options;
  const needsKey = provider.id !== 'tagin-free';

  if (needsKey && (connection.key === undefined || connection.key === '')) {
    throw new Error('API 키가 없습니다. 설정의 "AI 도우미" 탭에서 키를 넣어 주세요.');
  }

  if (connection.provider === 'anthropic') {
    return anthropicConversation({ key: connection.key ?? '', model: connection.model, system });
  }

  if (connection.provider === 'tagin-free') {
    return openAiConversation({
      baseUrl: options.relayUrl,
      system,
      models: async () => [RELAY_MODEL],
      fetcher,
    });
  }

  return openAiConversation({
    baseUrl: provider.baseUrl,
    key: connection.key,
    system,
    models: async () => [connection.model],
    fetcher,
  });
}
