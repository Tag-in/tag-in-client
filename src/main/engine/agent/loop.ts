import type { AgentEntry } from '../../../shared/agent/index.ts';
import { toSpec } from './tool.ts';
import type { AgentTool, Conversation, ToolCall, ToolResult } from './types.ts';

export interface TurnOptions {
  conversation: Conversation;
  tools: readonly AgentTool[];
  text: string;
  onEntry: (entry: AgentEntry) => void;
  maxSteps?: number;
  signal?: AbortSignal;
}

const DEFAULT_MAX_STEPS = 15;

const RESULT_LIMIT = 20_000;

const STOPPED = '사용자가 중지했습니다.';

const SKIPPED = '사용자가 중지해 실행하지 않았습니다';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function toText(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '완료');

  if (text.length <= RESULT_LIMIT) {
    return text;
  }

  return `${text.slice(0, RESULT_LIMIT)}\n(결과가 길어 뒷부분을 잘랐습니다)`;
}

async function runCall(tool: AgentTool | undefined, call: ToolCall): Promise<ToolResult> {
  if (tool === undefined) {
    return { id: call.id, content: `없는 도구입니다: ${call.name}`, isError: true };
  }

  try {
    const value = await tool.run(call.input);

    return { id: call.id, content: toText(value), isError: false };
  } catch (error) {
    return { id: call.id, content: errorText(error), isError: true };
  }
}

export async function runTurn(options: TurnOptions): Promise<void> {
  const { conversation, tools, onEntry } = options;
  const specs = tools.map(toSpec);
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;

  const { signal } = options;
  const isStopped = () => signal?.aborted === true;

  conversation.addUser(options.text);

  for (let step = 0; step < maxSteps; step += 1) {
    if (isStopped()) {
      onEntry({ kind: 'notice', text: STOPPED });

      return;
    }

    let reply;

    try {
      reply = await conversation.step(specs, signal);
    } catch (error) {
      if (isStopped()) {
        onEntry({ kind: 'notice', text: STOPPED });

        return;
      }

      throw error;
    }

    const { text, calls } = reply;

    if (text.trim() !== '') {
      onEntry({ kind: 'assistant', text: text.trim() });
    }

    if (calls.length === 0) {
      return;
    }

    const results: ToolResult[] = [];

    for (const call of calls) {
      if (isStopped()) {
        results.push({ id: call.id, content: SKIPPED, isError: true });

        continue;
      }

      const tool = tools.find((candidate) => candidate.name === call.name);
      const label = tool?.label ?? call.name;

      onEntry({ kind: 'tool', id: call.id, label, status: 'running' });

      const result = await runCall(tool, call);
      const status = result.isError ? 'error' : 'done';

      results.push(result);
      onEntry({ kind: 'tool', id: call.id, label, status });
    }

    conversation.addResults(results);
  }

  onEntry({
    kind: 'error',
    text: '작업 단계가 너무 많아 멈췄습니다. 이어서 하려면 다시 요청해 주세요.',
  });
}
