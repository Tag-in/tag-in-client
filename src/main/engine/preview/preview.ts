import { lstat } from 'node:fs/promises';
import { actionNodes, type Pipeline } from '../pipeline/index.ts';
import { previewNode } from './step.ts';
import type { FilePreview, PreviewStep } from './types.ts';
import { VirtualFiles } from './virtual-files.ts';

async function assertSource(path: string, files: VirtualFiles): Promise<void> {
  const stats = await lstat(path);

  if (!stats.isFile()) {
    throw new Error(`일반 파일이 아닙니다: ${path}`);
  }

  if (await files.isGone(path)) {
    throw new Error(`원본이 없습니다: ${path}`);
  }
}

export async function previewPipeline(
  pipeline: Pipeline,
  sourcePaths: readonly string[],
  allowedDirs: readonly string[],
): Promise<FilePreview[]> {
  const nodes = actionNodes(pipeline);
  const files = new VirtualFiles();
  const previews: FilePreview[] = [];

  for (const source of sourcePaths) {
    const steps: PreviewStep[] = [];
    const preview: FilePreview = { source, steps };
    let current = source;

    try {
      await assertSource(source, files);

      for (const node of nodes) {
        current = await previewNode(node, current, source, allowedDirs, files);
        steps.push({ operation: node.type, to: current });
      }
    } catch (error) {
      preview.error = (error as Error).message;
    }

    previews.push(preview);
  }

  return previews;
}
