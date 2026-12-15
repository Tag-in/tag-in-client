import { dirname, extname } from 'node:path';
import {
  openArchive,
  zipPassword,
  openImage,
  openResizable,
  planImage,
  planFixExtension,
  planModifiedTime,
  planRecord,
  planCommand,
  planRename,
  planReplaceName,
  planTransfer,
  transferCandidate,
  planUnzip,
  planZip,
  readConverted,
  type CommandOptions,
  type RecordOptions,
  type ConvertOptions,
  type ImageConvertOptions,
  type ReplaceOptions,
  type TransferOptions,
} from '../actions/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import type { PipelineNode } from '../pipeline/index.ts';
import {
  assertDirectory,
  codeOf,
  numberedFolder,
  numberedPath,
  type Candidate,
} from '../safe-fs/index.ts';
import type { PreviewStep } from './types.ts';
import type { VirtualFiles } from './virtual-files.ts';

async function planCandidate(
  node: PipelineNode,
  current: string,
  original: string,
  preserved: string,
): Promise<Candidate> {
  const { type, options } = node;

  if (type === 'rename') {
    return planRename(current, options.template as string, original);
  }

  if (type === 'replaceName') {
    const target = planReplaceName(current, options as ReplaceOptions);

    return (number) => numberedPath(target, number);
  }

  if (type === 'fixExtension') {
    const target = await planFixExtension(current, original);

    return (number) => numberedPath(target, number);
  }

  if (
    type === 'move' ||
    type === 'copy' ||
    type === 'convertEncoding' ||
    type === 'imageResize' ||
    type === 'stripMetadata'
  ) {
    const transfer = options as unknown as TransferOptions;
    const target = await planTransfer(current, transfer, original, preserved);

    return transferCandidate(target, transfer.collision);
  }

  if (type === 'imageConvert') {
    const target = await planImage(current, options as unknown as ImageConvertOptions, original);

    return (number) => numberedPath(target, number);
  }

  if (type === 'zip') {
    const target = await planZip(current, options as unknown as TransferOptions, original);

    return (number) => numberedPath(target, number);
  }

  if (type === 'unzip') {
    const target = await planUnzip(current, options as unknown as TransferOptions, original);

    return (number) => numberedFolder(target, number);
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

async function inspectArchive(current: string, original: string, password?: string): Promise<void> {
  const isZip = (path: string) => extname(path).toLowerCase() === '.zip';

  if (isZip(current) && !isZip(original)) {
    return;
  }

  const archive = await openArchive(original, password);

  await archive.close();
}

export async function previewNode(
  node: PipelineNode,
  current: string,
  original: string,
  allowedDirs: readonly string[],
  files: VirtualFiles,
  preserved: string,
): Promise<string> {
  if (node.type === 'trash') {
    await assertAllowed(current, allowedDirs);
    await files.remove(current);

    return current;
  }

  if (node.type === 'notify' || node.type === 'open') {
    await assertAllowed(current, allowedDirs);

    return current;
  }

  if (node.type === 'appendRecord') {
    const options = node.options as unknown as RecordOptions;
    const target = await planRecord(current, options, original);

    await assertAllowed(target, allowedDirs);
    await assertDirectory(options.folder);

    return target;
  }

  if (node.type === 'setDate') {
    await assertAllowed(current, allowedDirs);
    await planModifiedTime(current, node.options.basis as string, Date.now(), original);

    return current;
  }

  const candidate = await planCandidate(node, current, original, preserved);
  const keepsSource = [
    'convertEncoding',
    'imageConvert',
    'imageResize',
    'stripMetadata',
    'copy',
    'zip',
    'unzip',
  ].includes(node.type);

  await assertAllowed(current, allowedDirs);
  await assertAllowed(candidate(0), allowedDirs);

  if (node.options.folder !== undefined) {
    if (node.options.createFolder !== true) {
      await assertDirectory(node.options.folder as string);
    }

    await assertCreatable(dirname(candidate(0)));
  }

  if (node.type === 'convertEncoding') {
    await readConverted(original, node.options as unknown as ConvertOptions);
  }

  if (node.type === 'imageConvert') {
    await openImage(original);
  }

  if (node.type === 'imageResize' || node.type === 'stripMetadata') {
    await openResizable(original);
  }

  if (node.type === 'unzip') {
    const password = await zipPassword(node.options.password);

    await inspectArchive(current, original, password);
  }

  if (node.type === 'zip') {
    await zipPassword(node.options.password);
  }

  const to = await files.freePath(candidate, keepsSource ? undefined : current);

  if (!keepsSource) {
    await files.remove(current);
  }

  await files.add(to, original);

  return to;
}

export async function previewCommand(
  node: PipelineNode,
  current: string,
  original: string,
  allowedDirs: readonly string[],
  files: VirtualFiles,
): Promise<PreviewStep> {
  await assertAllowed(current, allowedDirs);

  const options = node.options as unknown as CommandOptions;

  if (options.folder !== undefined) {
    await assertAllowed(options.folder, allowedDirs);
    await assertDirectory(options.folder);
  }

  const plan = await planCommand(current, options, original);
  const { target } = plan;
  let to = current;

  if (target !== undefined) {
    to = await files.freePath((number) => numberedPath(target, number));

    await files.add(to);
  }

  return { operation: node.type, to, arguments: plan.arguments };
}
