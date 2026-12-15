import type { Conversation, Fetcher, ModelStep, ToolResult, ToolSpec } from './types.ts';

interface WireCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface WireMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: WireCall[];
  tool_call_id?: string;
}

interface WireResponse {
  choices?: { message?: { content?: string | null; tool_calls?: WireCall[] } }[];
  error?: { message?: string } | string;
  message?: string | string[];
}

export interface OpenAiOptions {
  baseUrl: string;
  key?: string;
  system: string;
  models: () => Promise<string[]>;
  fetcher?: Fetcher;
}

const TIMEOUT_MS = 240_000;

export class ProviderError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function isRetriable(error: unknown): boolean {
  return error instanceof ProviderError && (error.status === 429 || error.status >= 500);
}

function parseArguments(text: string): unknown {
  try {
    return JSON.parse(text === '' ? '{}' : text);
  } catch {
    return text;
  }
}

function withTimeout(signal: AbortSignal | undefined): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);

  return signal === undefined ? timeout : AbortSignal.any([timeout, signal]);
}

export function headersFor(key: string | undefined): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (key !== undefined && key !== '') {
    headers.Authorization = `Bearer ${key}`;
  }

  return headers;
}

export async function readFailure(response: Response): Promise<ProviderError> {
  const body = (await response.json().catch(() => ({}))) as WireResponse;
  const providerMessage = typeof body.error === 'object' ? body.error.message : undefined;
  const serverMessage = Array.isArray(body.message) ? body.message.join(', ') : body.message;
  const detail = providerMessage ?? serverMessage ?? response.statusText;

  return new ProviderError(response.status, `AI 응답 오류 (${response.status}): ${detail}`);
}

export function openAiConversation(options: OpenAiOptions): Conversation {
  const fetcher = options.fetcher ?? fetch;
  const history: WireMessage[] = [{ role: 'system', content: options.system }];

  async function request(
    model: string,
    tools: readonly ToolSpec[],
    signal?: AbortSignal,
  ): Promise<WireResponse> {
    const wireTools = tools.map((tool) => ({
      type: 'function',
      function: { name: tool.name, description: tool.description, parameters: tool.schema },
    }));
    const body = JSON.stringify({ model, messages: history, tools: wireTools });
    const response = await fetcher(`${options.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: headersFor(options.key),
      body,
      signal: withTimeout(signal),
    });

    if (!response.ok) {
      throw await readFailure(response);
    }

    return (await response.json()) as WireResponse;
  }

  async function requestAny(
    tools: readonly ToolSpec[],
    signal?: AbortSignal,
  ): Promise<WireResponse> {
    const models = await options.models();
    let lastError: unknown = new Error('쓸 수 있는 모델이 없습니다');

    for (const model of models) {
      try {
        return await request(model, tools, signal);
      } catch (error) {
        lastError = error;

        if (!isRetriable(error)) {
          throw error;
        }
      }
    }

    throw lastError;
  }

  return {
    addUser(text) {
      history.push({ role: 'user', content: text });
    },

    async step(tools, signal): Promise<ModelStep> {
      const data = await requestAny(tools, signal);
      const message = data.choices?.[0]?.message;

      if (message === undefined) {
        throw new Error('AI가 빈 응답을 보냈습니다');
      }

      const wireCalls = message.tool_calls ?? [];
      const text = message.content ?? '';

      history.push({
        role: 'assistant',
        content: text,
        ...(wireCalls.length > 0 && { tool_calls: wireCalls }),
      });

      const calls = wireCalls.map((call) => ({
        id: call.id,
        name: call.function.name,
        input: parseArguments(call.function.arguments),
      }));

      return { text, calls };
    },

    addResults(results: readonly ToolResult[]) {
      for (const result of results) {
        history.push({ role: 'tool', tool_call_id: result.id, content: result.content });
      }
    },
  };
}
