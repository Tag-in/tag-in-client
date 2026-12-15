import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listModels } from '../src/main/engine/agent/models.ts';

test('OpenRouter 무료 연결은 무료이면서 도구를 지원하는 모델만 고른다', async () => {
  const models = [
    {
      id: 'free-tools',
      pricing: { prompt: '0', completion: '0' },
      supported_parameters: ['tools'],
    },
    { id: 'free-no-tools', pricing: { prompt: '0', completion: '0' }, supported_parameters: [] },
    { id: 'paid', pricing: { prompt: '0.1', completion: '0.2' }, supported_parameters: ['tools'] },
  ];
  const fetcher: typeof fetch = async (url) => {
    assert.equal(String(url), 'https://openrouter.ai/api/v1/models');

    return new Response(JSON.stringify({ data: models }));
  };

  const listed = await listModels({ provider: 'openrouter-free', model: '', key: 'k' }, fetcher);

  assert.deepEqual(listed, ['free-tools']);
});
