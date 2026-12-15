import { lstat } from 'node:fs/promises';
import {
  chooseBranch,
  chooseDuplicateBranch,
  chooseExtractBranch,
  isBranch,
  resolveNode,
  readFactsFor,
  stopMessage,
  waitSeconds,
  type Branch,
} from '../condition/index.ts';
import { ERROR_PORT, keepsSource, watchScope } from '../../../shared/pipeline/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { explainFailure } from '../safe-fs/index.ts';
import { applySet, initialVariables, withScope } from '../variables/index.ts';
import { TemplateError } from '../template/index.ts';
import { previewCommand, previewNode } from './step.ts';
import type { FilePreview, PreviewStep } from './types.ts';
import { VirtualFiles } from './virtual-files.ts';

const DATE_VARIABLE = /\$\{(date|year|month)\}/;

function usesDate(node: PipelineNode): boolean {
  return isBranch(node) || DATE_VARIABLE.test(JSON.stringify(node.options));
}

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
): Promise<Branch> {
  await assertAllowed(current, allowedDirs);

  if (node.type === 'extract') {
    return chooseExtractBranch(node, current, original);
  }

  if (node.type === 'duplicate') {
    return chooseDuplicateBranch(node, original, allowedDirs);
  }

  const facts = await readFactsFor(node, current, watchFolder, original);
  const createdAt = isCopy ? new Date() : facts.createdAt;

  return chooseBranch(node, { ...facts, createdAt });
}

export async function previewPipeline(
  pipeline: Pipeline,
  sourcePaths: readonly string[],
  allowedDirs: readonly string[],
  shouldStop: () => boolean = () => false,
): Promise<FilePreview[]> {
  const start = firstNode(pipeline);
  const { folder } = watchScope(pipeline);
  const files = new VirtualFiles();
  const previews: FilePreview[] = [];

  for (const source of sourcePaths) {
    if (shouldStop()) {
      break;
    }

    const collisionsBefore = files.collisions;
    const steps: PreviewStep[] = [];
    const preview: FilePreview = { source, steps };
    let current = source;
    let node = start;
    let isCopy = false;
    let isZipped = false;
    let isConverted = false;
    let isCommandOutput = false;
    let isRedated = false;
    const extracted: Record<string, string> = {};

    const scope = { variables: initialVariables(pipeline) };

    await withScope(scope, async () => {
      try {
        await assertSource(source, files);

        while (node) {
          const active = node;

          try {
            if (isRedated && usesDate(node)) {
              throw new Error('수정일을 바꾼 뒤 날짜를 쓰는 단계의 결과는 실행해야 알 수 있습니다');
            }

            if (isBranch(node)) {
              if (isZipped) {
                throw new Error('압축 뒤의 조건 결과는 실행해야 알 수 있습니다');
              }

              if (isConverted) {
                throw new Error('파일을 변환한 뒤의 조건 결과는 실행해야 알 수 있습니다');
              }

              if (isCommandOutput) {
                throw new Error('명령 결과의 조건은 실행해야 알 수 있습니다');
              }

              const branch = await previewCondition(
                node,
                current,
                source,
                folder,
                allowedDirs,
                isCopy,
              );
              const { port, operation, values } = branch;

              Object.assign(extracted, values);
              Object.assign(scope.variables, values);

              steps.push({ operation, to: current });
              node = nextNode(pipeline, node, port);

              continue;
            }

            if (node.type === 'set') {
              await applySet(pipeline, node, source, scope);
              steps.push({ operation: 'set', to: current });
              node = nextNode(pipeline, node);

              continue;
            }

            if (node.type === 'stop') {
              const message = await stopMessage(node, current, source);

              if (node.options.status === 'failure') {
                throw new Error(message || '실행 끝내기 노드에서 실패로 끝났습니다');
              }

              steps.push({ operation: 'stop', to: current, message });

              break;
            }

            if (node.type === 'wait') {
              await waitSeconds(node, current, source);
              steps.push({ operation: 'wait', to: current });
              node = nextNode(pipeline, node);

              continue;
            }

            const resolved = resolveNode(node, extracted);

            if (node.type === 'command') {
              const step = await previewCommand(resolved, current, source, allowedDirs, files);

              isCommandOutput = isCommandOutput || step.to !== current;
              current = step.to;
              steps.push(step);
              node = nextNode(pipeline, node);

              continue;
            }

            const to = await previewNode(resolved, current, source, allowedDirs, files);

            isRedated = isRedated || node.type === 'setDate';

            steps.push({ operation: node.type, to });

            if (!keepsSource(node) && node.type !== 'appendRecord') {
              current = to;
              isCopy = isCopy || node.type === 'copy';
              isZipped = isZipped || node.type === 'zip';
              isConverted =
                isConverted ||
                node.type === 'convertEncoding' ||
                node.type === 'imageConvert' ||
                node.type === 'imageResize' ||
                node.type === 'stripMetadata';
            }

            node = nextNode(pipeline, node);
          } catch (error) {
            const handler = nextNode(pipeline, active, ERROR_PORT);
            const reachedLimit = error instanceof TemplateError && error.kind === 'limit';

            if (handler === undefined || reachedLimit) {
              throw error;
            }

            const failure = explainFailure(error as Error);
            const message =
              error instanceof TemplateError ? `노드 '${active.id}': ${failure}` : failure;

            steps.push({ operation: active.type, to: current, message, failedNodeId: active.id });
            scope.variables.error = message;
            scope.variables.errorNode = active.id;
            node = handler;
          }
        }
      } catch (error) {
        preview.error = explainFailure(error as Error);
        preview.failedNodeId = node?.id;
        preview.reachedLimit = error instanceof TemplateError && error.kind === 'limit';
      }
    });

    preview.collided = files.collisions > collisionsBefore;

    previews.push(preview);
  }

  return previews;
}
