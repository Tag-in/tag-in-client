import type { PipelineNode } from '../../../shared/pipeline/index.ts';
import { TransferSkipped } from './transfer.ts';

export function unmatchedTrash(node: PipelineNode, path: string): Error {
  if (node.options.otherwise === 'error') {
    return new Error(`휴지통 조건에 맞지 않습니다: ${path}`);
  }

  return new TransferSkipped(`휴지통 조건에 맞지 않아 그대로 두었습니다: ${path}`);
}
