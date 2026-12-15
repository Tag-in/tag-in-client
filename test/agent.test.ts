import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import type { AgentEntry } from '../src/shared/agent/index.ts';
import { runTurn } from '../src/main/engine/agent/loop.ts';
import { openAiConversation } from '../src/main/engine/agent/openai.ts';
import { defineTool, toSpec } from '../src/main/engine/agent/tool.ts';
import type { Conversation, ModelStep, ToolResult } from '../src/main/engine/agent/types.ts';

function scripted(steps: ModelStep[]) {
  const results: ToolResult[][] = [];
  const users: string[] = [];
  const conversation: Conversation = {
    addUser: (text) => {
      users.push(text);
    },
    step: async () => {
      const next = steps.shift();

      assert.ok(next, '예상보다 많은 단계를 요청했습니다');

      return next;
    },
    addResults: (batch) => {
      results.push([...batch]);
    },
  };

  return { conversation, results, users };
}

const ADD = defineTool({
  name: 'add',
  label: '더하기',
  description: '두 수를 더합니다',
  input: z.object({ left: z.number(), right: z.number() }),
  run: async ({ left, right }) => left + right,
});

test('도구 호출을 실행하고 결과를 돌려준 뒤 답을 기록한다', async () => {
  const { conversation, results, users } = scripted([
    { text: '', calls: [{ id: 'call-1', name: 'add', input: { left: 2, right: 3 } }] },
    { text: '5입니다', calls: [] },
  ]);
  const entries: AgentEntry[] = [];

  await runTurn({
    conversation,
    tools: [ADD],
    text: '2+3',
    onEntry: (entry) => entries.push(entry),
  });

  assert.deepEqual(users, ['2+3']);
  assert.deepEqual(results, [[{ id: 'call-1', content: '5', isError: false }]]);
  assert.deepEqual(entries, [
    { kind: 'tool', id: 'call-1', label: '더하기', status: 'running' },
    { kind: 'tool', id: 'call-1', label: '더하기', status: 'done' },
    { kind: 'assistant', text: '5입니다' },
  ]);
});

test('잘못된 입력과 없는 도구는 오류 결과로 AI에게 돌려준다', async () => {
  const { conversation, results } = scripted([
    {
      text: '',
      calls: [
        { id: 'bad', name: 'add', input: { left: 'two' } },
        { id: 'missing', name: 'delete_everything', input: {} },
      ],
    },
    { text: '실패했습니다', calls: [] },
  ]);

  await runTurn({ conversation, tools: [ADD], text: '더해 줘', onEntry: () => undefined });

  const [batch] = results;

  assert.equal(batch[0].isError, true);
  assert.match(batch[0].content, /입력이 올바르지 않습니다/);
  assert.deepEqual(batch[1], {
    id: 'missing',
    content: '없는 도구입니다: delete_everything',
    isError: true,
  });
});

test('단계 상한에 닿으면 멈추고 알린다', async () => {
  const call = { text: '', calls: [{ id: 'loop', name: 'add', input: { left: 1, right: 1 } }] };
  const { conversation } = scripted([call, call]);
  const entries: AgentEntry[] = [];

  await runTurn({
    conversation,
    tools: [ADD],
    text: '계속',
    onEntry: (entry) => entries.push(entry),
    maxSteps: 2,
  });

  assert.equal(entries.at(-1)?.kind, 'error');
});

test('도구 명세에는 JSON 스키마의 $schema를 넣지 않는다', () => {
  const spec = toSpec(ADD);

  assert.equal(spec.schema.$schema, undefined);
  assert.equal(spec.schema.type, 'object');
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

test('OpenAI 호환 연결은 바쁜 모델을 건너뛰고 다음 모델로 도구 호출을 받는다', async () => {
  const requested: { model: string; authorization: string | null }[] = [];
  const fetcher: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { model: string };
    const headers = new Headers(init?.headers);

    requested.push({ model: body.model, authorization: headers.get('Authorization') });

    if (body.model === 'busy') {
      return jsonResponse(429, { error: { message: 'rate limited' } });
    }

    const toolCall = {
      id: 'call-1',
      type: 'function',
      function: { name: 'add', arguments: '{"left":1,"right":2}' },
    };

    return jsonResponse(200, { choices: [{ message: { content: null, tool_calls: [toolCall] } }] });
  };
  const conversation = openAiConversation({
    baseUrl: 'https://example.test/v1',
    key: 'secret',
    system: '시스템',
    models: async () => ['busy', 'free'],
    fetcher,
  });

  conversation.addUser('1+2');

  const step = await conversation.step([toSpec(ADD)]);

  assert.deepEqual(
    requested.map((request) => request.model),
    ['busy', 'free'],
  );
  assert.equal(requested[0].authorization, 'Bearer secret');
  assert.deepEqual(step.calls, [{ id: 'call-1', name: 'add', input: { left: 1, right: 2 } }]);
});

test('OpenAI 호환 연결은 키 오류를 다른 모델로 넘기지 않고 알린다', async () => {
  let count = 0;
  const fetcher: typeof fetch = async () => {
    count += 1;

    return jsonResponse(401, { error: { message: 'invalid key' } });
  };
  const conversation = openAiConversation({
    baseUrl: 'https://example.test/v1',
    system: '시스템',
    models: async () => ['first', 'second'],
    fetcher,
  });

  conversation.addUser('안녕');

  await assert.rejects(conversation.step([]), /401.*invalid key/);
  assert.equal(count, 1);
});

test('중지하면 실행 중인 도구는 마치고 나머지 도구와 다음 단계는 하지 않는다', async () => {
  const controller = new AbortController();
  const ran: string[] = [];
  const stopper = defineTool({
    name: 'stopper',
    label: '중지 누르기',
    description: '실행 중에 중지를 누른다',
    input: z.object({}),
    run: async () => {
      ran.push('stopper');
      controller.abort();

      return '완료';
    },
  });
  const { conversation, results } = scripted([
    {
      text: '',
      calls: [
        { id: 'first', name: 'stopper', input: {} },
        { id: 'second', name: 'add', input: { left: 1, right: 1 } },
      ],
    },
  ]);
  const entries: AgentEntry[] = [];

  await runTurn({
    conversation,
    tools: [stopper, ADD],
    text: '해 줘',
    onEntry: (entry) => entries.push(entry),
    signal: controller.signal,
  });

  assert.deepEqual(ran, ['stopper']);
  assert.deepEqual(results[0][1], {
    id: 'second',
    content: '사용자가 중지해 실행하지 않았습니다',
    isError: true,
  });
  assert.deepEqual(entries.at(-1), { kind: 'notice', text: '사용자가 중지했습니다.' });
});

test('AI 응답을 기다리는 중에 중지하면 오류가 아니라 중지로 알린다', async () => {
  const controller = new AbortController();
  const conversation: Conversation = {
    addUser: () => undefined,
    step: async (_tools, signal) => {
      controller.abort();
      signal?.throwIfAborted();

      return { text: '', calls: [] };
    },
    addResults: () => undefined,
  };
  const entries: AgentEntry[] = [];

  await runTurn({
    conversation,
    tools: [],
    text: '안녕',
    onEntry: (entry) => entries.push(entry),
    signal: controller.signal,
  });

  assert.deepEqual(entries, [{ kind: 'notice', text: '사용자가 중지했습니다.' }]);
});
