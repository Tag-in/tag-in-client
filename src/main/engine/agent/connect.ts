import { providerOf } from '../../../shared/agent/index.ts';
import { anthropicConversation } from './anthropic.ts';
import { listModels } from './models.ts';
import { openAiConversation } from './openai.ts';
import type { Connection, Conversation, Fetcher } from './types.ts';

const FREE_ROTATION = 5;

function freeModels(connection: Connection, fetcher: Fetcher): () => Promise<string[]> {
  let cached: string[] | undefined;

  return async () => {
    if (connection.model !== '') {
      return [connection.model];
    }

    if (cached === undefined) {
      const listed = await listModels(connection, fetcher);

      cached = listed.slice(0, FREE_ROTATION);
    }

    if (cached.length === 0) {
      throw new Error('지금 쓸 수 있는 무료 모델이 없습니다. 잠시 뒤에 다시 시도해 주세요.');
    }

    return cached;
  };
}

export function openConversation(
  connection: Connection,
  system: string,
  fetcher: Fetcher = fetch,
): Conversation {
  const provider = providerOf(connection.provider);

  if (provider.needsKey && (connection.key === undefined || connection.key === '')) {
    throw new Error('API 키가 없습니다. "AI 연결" 탭에서 키를 넣어 주세요.');
  }

  if (connection.provider === 'anthropic') {
    return anthropicConversation({ key: connection.key ?? '', model: connection.model, system });
  }

  const isFreeRotation = connection.provider === 'openrouter-free';
  const fixed = async () => [connection.model];
  const models = isFreeRotation ? freeModels(connection, fetcher) : fixed;

  return openAiConversation({
    baseUrl: provider.baseUrl,
    key: connection.key,
    system,
    models,
    fetcher,
  });
}
