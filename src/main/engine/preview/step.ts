import { dirname } from 'node:path';
import { planRename, planTransfer, type TransferOptions } from '../actions/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import type { PipelineNode } from '../pipeline/index.ts';
import { assertDirectory, codeOf, numberedPath, type Candidate } from '../safe-fs/index.ts';
import type { VirtualFiles } from './virtual-files.ts';

async function planCandidate(
  node: PipelineNode,
  current: string,
  original: string,
): Promise<Candidate> {
  const { type, options } = node;

  if (type === 'rename') {
    return planRename(current, options.template as string, original);
  }

  if (type === 'move' || type === 'copy') {
    const transfer = options as unknown as TransferOptions;
    const target = await planTransfer(current, transfer, original);

    return (number) => numberedPath(target, number);
  }

  throw new Error(`실행할 수 없는 노드 종류: ${type}`);
}

async function assertCreatable(directory: string): Promise<void> {
  try {
    await assertDirectory(directory);
  } catch (error) {
    if (codeOf(error) !== 'ENOENT') {
      throw error;
    }

    await assertCreatable(dirname(directory));
  }
}

export async function previewNode(
  node: PipelineNode,
  current: string,
  original: string,
  allowedDirs: readonly string[],
  files: VirtualFiles,
): Promise<string> {
  if (node.type === 'trash') {
    await assertAllowed(current, allowedDirs);
    await files.remove(current);

    return current;
  }

  const candidate = await planCandidate(node, current, original);
  const keepsSource = node.type === 'copy';

  await assertAllowed(current, allowedDirs);
  await assertAllowed(candidate(0), allowedDirs);

  if (node.type !== 'rename') {
    await assertDirectory(node.options.folder as string);
    await assertCreatable(dirname(candidate(0)));
  }

  const to = await files.freePath(candidate, keepsSource ? undefined : current);

  if (!keepsSource) {
    await files.remove(current);
  }

  await files.add(to);

  return to;
}
