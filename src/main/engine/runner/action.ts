import {
  executeCopy,
  executeMove,
  executeRename,
  executeUnzip,
  executeZip,
  type ActionResult,
  type TransferOptions,
} from '../actions/index.ts';
import type { PipelineNode } from '../pipeline/index.ts';
import type { OnPlace } from '../safe-fs/index.ts';

export async function executeNode(
  node: PipelineNode,
  source: string,
  allowedDirs: readonly string[],
  onPlace: OnPlace,
): Promise<ActionResult> {
  const { type, options } = node;

  if (type === 'rename') {
    return executeRename(source, options.template as string, allowedDirs, onPlace);
  }

  if (type === 'move') {
    return executeMove(source, options as unknown as TransferOptions, allowedDirs, onPlace);
  }

  if (type === 'copy') {
    return executeCopy(source, options as unknown as TransferOptions, allowedDirs, onPlace);
  }

  if (type === 'zip') {
    return executeZip(source, options as unknown as TransferOptions, allowedDirs, onPlace);
  }

  if (type === 'unzip') {
    return executeUnzip(source, options as unknown as TransferOptions, allowedDirs, onPlace);
  }

  if (type === 'command') {
    throw new Error('명령 노드 실행은 아직 지원하지 않습니다');
  }

  throw new Error(`실행할 수 없는 노드 종류: ${type}`);
}
