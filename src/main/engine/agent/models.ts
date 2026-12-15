import { providerOf } from '../../../shared/agent/index.ts';
import { listAnthropicModels } from './anthropic.ts';
import { headersFor, readFailure } from './openai.ts';
import type { Connection, Fetcher } from './types.ts';

const TIMEOUT_MS = 30_000;

export async function listModels(
  connection: Connection,
  fetcher: Fetcher = fetch,
): Promise<string[]> {
  if (connection.provider === 'tagin-free') {
    return [];
  }

  if (connection.provider === 'anthropic') {
    return listAnthropicModels(connection.key ?? '');
  }

  const { baseUrl } = providerOf(connection.provider);
  const response = await fetcher(`${baseUrl}/models`, {
    headers: headersFor(connection.key),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    throw await readFailure(response);
  }

  const body = (await response.json()) as { data?: { id: string }[] };
  const entries = body.data ?? [];

  return entries.map((entry) => entry.id);
}
