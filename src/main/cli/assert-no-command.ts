import type { Pipeline } from '../engine/pipeline/index.ts';

export function assertNoCommand(pipeline: Pipeline): void {
  if (pipeline.nodes.some((node) => node.type === 'command')) {
    throw new Error('명령 노드가 있는 파이프라인은 터미널에서 실행할 수 없습니다');
  }
}
