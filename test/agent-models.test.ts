import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openConversation } from '../src/main/engine/agent/connect.ts';
import { listModels } from '../src/main/engine/agent/models.ts';
import { providerOfKey } from '../src/shared/agent/index.ts';

function reply(): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: '안녕하세요' } }] }));
}

test('기본 무료 AI는 키 없이 Tag-in 서버로 보낸다', async () => {
  const sent: { url: string; authorization: string | null; model: string }[] = [];
  const fetcher: typeof fetch = async (url, init) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body)) as { model: string };

    sent.push({ url: String(url), authorization: headers.get('Authorization'), model: body.model });

    return reply();
  };
  const conversation = openConversation(
    { provider: 'tagin-free', model: '' },
    { system: '시스템', relayUrl: 'http://relay.test/api/ai', fetcher },
  );

  conversation.addUser('안녕');

  const step = await conversation.step([]);

  assert.equal(step.text, '안녕하세요');
  assert.deepEqual(sent, [
    { url: 'http://relay.test/api/ai/chat/completions', authorization: null, model: 'auto' },
  ]);
});

test('유료 연결은 키가 없으면 대화를 시작하지 않는다', () => {
  assert.throws(
    () =>
      openConversation({ provider: 'openai', model: 'gpt-4.1-mini' }, { system: '', relayUrl: '' }),
    /API 키가 없습니다/,
  );
});

test('서버의 한도 오류 메시지를 그대로 보여 준다', async () => {
  const fetcher: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        statusCode: 429,
        message: '오늘 한도를 모두 썼습니다',
        error: 'Too Many Requests',
      }),
      {
        status: 429,
      },
    );
  const conversation = openConversation(
    { provider: 'tagin-free', model: '' },
    { system: '', relayUrl: 'http://relay.test/api/ai', fetcher },
  );

  conversation.addUser('안녕');

  await assert.rejects(conversation.step([]), /429.*오늘 한도를 모두 썼습니다/);
});

test('유료 연결의 모델 목록을 불러온다', async () => {
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(String(url), 'https://api.openai.com/v1/models');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer key');

    return new Response(JSON.stringify({ data: [{ id: 'gpt-a' }, { id: 'gpt-b' }] }));
  };

  const listed = await listModels({ provider: 'openai', model: '', key: 'key' }, fetcher);

  assert.deepEqual(listed, ['gpt-a', 'gpt-b']);
});

test('API 키 모양으로 어느 회사의 AI인지 알아낸다', () => {
  const cases = [
    ['sk-ant-api03-abc', 'anthropic'],
    ['sk-or-v1-abc', 'openrouter'],
    ['AIzaSyAbc', 'gemini'],
    ['sk-proj-abc', 'openai'],
    ['  sk-abc  ', 'openai'],
    ['gsk_abc', undefined],
    ['', undefined],
  ] as const;

  for (const [key, expected] of cases) {
    assert.equal(providerOfKey(key)?.id, expected, key);
  }
});
