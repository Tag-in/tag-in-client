import {
  executeConvert,
  executeCopy,
  executeFixExtension,
  executeImageConvert,
  executeImageResize,
  executeStripMetadata,
  executeMove,
  executeRename,
  executeReplaceName,
  executeUnzip,
  executeZip,
  type ActionResult,
  type ArchiveOptions,
  type ConvertOptions,
  type ImageConvertOptions,
  type ImageResizeOptions,
  type ReplaceOptions,
  type StripMetadataOptions,
  type TransferOptions,
} from '../actions/index.ts';
import type { PipelineNode } from '../pipeline/index.ts';
import type { OnPlace } from '../safe-fs/index.ts';

export async function executeNode(
  node: PipelineNode,
  source: string,
  allowedDirs: readonly string[],
  onPlace: OnPlace,
  preserved: string,
): Promise<ActionResult> {
  const { type, options } = node;

  if (type === 'rename') {
    return executeRename(source, options.template as string, allowedDirs, onPlace);
  }

  if (type === 'replaceName') {
    return executeReplaceName(source, options as ReplaceOptions, allowedDirs, onPlace);
  }

  if (type === 'fixExtension') {
    return executeFixExtension(source, allowedDirs, onPlace);
  }

  if (type === 'convertEncoding') {
    return executeConvert(source, options as unknown as ConvertOptions, allowedDirs, onPlace);
  }

  if (type === 'imageConvert') {
    return executeImageConvert(
      source,
      options as unknown as ImageConvertOptions,
      allowedDirs,
      onPlace,
    );
  }

  if (type === 'imageResize') {
    return executeImageResize(
      source,
      options as unknown as ImageResizeOptions,
      allowedDirs,
      onPlace,
    );
  }

  if (type === 'stripMetadata') {
    return executeStripMetadata(
      source,
      options as unknown as StripMetadataOptions,
      allowedDirs,
      onPlace,
    );
  }

  if (type === 'move') {
    return executeMove(
      source,
      options as unknown as TransferOptions,
      allowedDirs,
      onPlace,
      preserved,
    );
  }

  if (type === 'copy') {
    return executeCopy(
      source,
      options as unknown as TransferOptions,
      allowedDirs,
      onPlace,
      preserved,
    );
  }

  if (type === 'zip') {
    return executeZip(source, options as unknown as ArchiveOptions, allowedDirs, onPlace);
  }

  if (type === 'unzip') {
    return executeUnzip(source, options as unknown as ArchiveOptions, allowedDirs, onPlace);
  }

  throw new Error(`실행할 수 없는 노드 종류: ${type}`);
}
