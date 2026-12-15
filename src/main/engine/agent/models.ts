import { providerOf } from '../../../shared/agent/index.ts';
import { listAnthropicModels } from './anthropic.ts';
import { headersFor, readFailure } from './openai.ts';
import type { Connection, Fetcher } from './types.ts';

interface ModelEntry {
  id: string;
  pricing?: { prompt?: string; completion?: string };
  supported_parameters?: string[];
}

const TIMEOUT_MS = 30_000;

function isFreeWithTools(entry: ModelEntry): boolean {
  const isFree = entry.pricing?.prompt === '0' && entry.pricing.completion === '0';
  const hasTools = entry.supported_parameters?.includes('tools') === true;

  return isFree && hasTools;
}

export async function listModels(
  connection: Connection,
  fetcher: Fetcher = fetch,
): Promise<string[]> {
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

  const body = (await response.json()) as { data?: ModelEntry[] };
  const entries = body.data ?? [];
  const isFreeOnly = connection.provider === 'openrouter-free';
  const usable = isFreeOnly ? entries.filter(isFreeWithTools) : entries;

  return usable.map((entry) => entry.id);
}
