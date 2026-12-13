import {
  executeCopy,
  executeMove,
  executeRename,
  type ActionResult,
  type TransferOptions,
} from '../actions/index.ts';
import type { PipelineNode } from '../pipeline/index.ts';

export async function executeNode(
  node: PipelineNode,
  source: string,
  allowedDirs: readonly string[],
): Promise<ActionResult> {
  const { type, options } = node;

  if (type === 'rename') {
    return executeRename(source, options.template as string, allowedDirs);
  }

  if (type === 'move') {
    return executeMove(source, options as unknown as TransferOptions, allowedDirs);
  }

  if (type === 'copy') {
    return executeCopy(source, options as unknown as TransferOptions, allowedDirs);
  }

  throw new Error(`실행할 수 없는 노드 종류: ${type}`);
}
