import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasAction,
  pipelineGroup,
  setupProblems,
  sharedWatchers,
} from '../src/renderer/features/pipeline-status.ts';
import type { PipelineSummary } from '../src/shared/ipc/index.ts';

function pipeline(id: string, overrides: Partial<PipelineSummary> = {}): PipelineSummary {
  return {
    id,
    name: id,
    watchFolder: '/watch',
    enabled: true,
    nodeTypes: ['watch', 'move'],
    missingFolders: [],
    deniedFolders: [],
    unallowedFolders: [],
    ...overrides,
  };
}

test('트리거와 분기만 있으면 액션이 없다고 본다', () => {
  const onlyBranches = pipeline('a', { nodeTypes: ['watch', 'condition', 'switch', 'extract'] });

  assert.equal(hasAction(onlyBranches), false);
  assert.equal(hasAction(pipeline('b')), true);
  assert.equal(hasAction(pipeline('c', { nodeTypes: ['watch', 'notify'] })), true);
});

test('같은 폴더를 감시하는 켜진 다른 파이프라인의 이름을 알려 준다', () => {
  const target = pipeline('a');
  const others = [
    target,
    pipeline('b', { watchFolder: '/watch/' }),
    pipeline('c', { enabled: false }),
    pipeline('d', { watchFolder: '/other' }),
  ];

  assert.deepEqual(sharedWatchers(target, others), ['b']);
});

test('직접 실행 파이프라인은 감시 폴더가 없으므로 겹치지 않는다', () => {
  const manual = pipeline('a', { watchFolder: '' });
  const others = [manual, pipeline('b', { watchFolder: '' })];

  assert.deepEqual(sharedWatchers(manual, others), []);
});

test('설정 필요 원인마다 다른 문구를 낸다', () => {
  const denied = pipeline('a', { missingFolders: ['/x'], deniedFolders: ['/x'] });
  const unallowed = pipeline('b', { missingFolders: ['/y'], unallowedFolders: ['/y'] });
  const missing = pipeline('c', { missingFolders: ['/z'] });

  assert.equal(setupProblems(denied).length, 1);
  assert.match(setupProblems(denied)[0], /권한/);
  assert.match(setupProblems(unallowed)[0], /허용/);
  assert.match(setupProblems(missing)[0], /없습니다/);
});

test('파이프라인을 자동 실행, 직접 실행, 함수로 나눈다', () => {
  const manual = pipeline('m', { watchFolder: '', nodeTypes: ['manual', 'move'] });
  const functional = pipeline('f', { watchFolder: '', parameters: {} });

  assert.equal(pipelineGroup(pipeline('a')), 'auto');
  assert.equal(pipelineGroup(manual), 'manual');
  assert.equal(pipelineGroup(functional), 'function');
});
