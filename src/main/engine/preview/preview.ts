import { lstat } from 'node:fs/promises';
import {
  conditionOperation,
  evaluate,
  readFacts,
  type Port,
  type Rule,
} from '../condition/index.ts';
import { keepsSource, watchScope } from '../../../shared/pipeline/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { explainFailure } from '../safe-fs/index.ts';
import { previewCommand, previewNode } from './step.ts';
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

async function previewCondition(
  node: PipelineNode,
  current: string,
  original: string,
  watchFolder: string,
  allowedDirs: readonly string[],
  isCopy: boolean,
): Promise<Port> {
  await assertAllowed(current, allowedDirs);

  const facts = await readFacts(current, watchFolder, original);
  const createdAt = isCopy ? new Date() : facts.createdAt;
  const isMet = evaluate(node.options.rule as Rule, { ...facts, createdAt });

  return isMet ? 'true' : 'false';
}

export async function previewPipeline(
  pipeline: Pipeline,
  sourcePaths: readonly string[],
  allowedDirs: readonly string[],
): Promise<FilePreview[]> {
  const start = firstNode(pipeline);
  const { folder } = watchScope(pipeline);
  const files = new VirtualFiles();
  const previews: FilePreview[] = [];

  for (const source of sourcePaths) {
    const steps: PreviewStep[] = [];
    const preview: FilePreview = { source, steps };
    let current = source;
    let node = start;
    let isCopy = false;
    let isZipped = false;
    let isCommandOutput = false;

    try {
      await assertSource(source, files);

      while (node) {
        if (node.type === 'condition') {
          if (isZipped) {
            throw new Error('압축 뒤의 조건 결과는 실행해야 알 수 있습니다');
          }

          if (isCommandOutput) {
            throw new Error('명령 결과의 조건은 실행해야 알 수 있습니다');
          }

          const port = await previewCondition(node, current, source, folder, allowedDirs, isCopy);

          steps.push({ operation: conditionOperation(port), to: current });
          node = nextNode(pipeline, node, port);

          continue;
        }

        if (node.type === 'command') {
          const step = await previewCommand(node, current, source, allowedDirs, files);

          isCommandOutput = isCommandOutput || step.to !== current;
          current = step.to;
          steps.push(step);
          node = nextNode(pipeline, node);

          continue;
        }

        const to = await previewNode(node, current, source, allowedDirs, files);

        steps.push({ operation: node.type, to });

        if (!keepsSource(node)) {
          current = to;
          isCopy = isCopy || node.type === 'copy';
          isZipped = isZipped || node.type === 'zip';
        }

        node = nextNode(pipeline, node);
      }
    } catch (error) {
      preview.error = explainFailure(error as Error);
    }

    previews.push(preview);
  }

  return previews;
}
