import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completeLayout, moveCard } from '../src/shared/dashboard/index.ts';

test('카드를 앞이나 뒤의 카드 자리로 옮긴다', () => {
  const layout = completeLayout([]);

  const later = moveCard(layout, 'metrics', 'trend');
  const earlier = moveCard(later, 'metrics', 'trend');

  assert.deepEqual(
    later.slice(0, 2).map((card) => card.id),
    ['trend', 'metrics'],
  );
  assert.deepEqual(earlier, layout);
});
