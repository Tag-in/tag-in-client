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
import {
  ERROR_PORT,
  isLoop,
  isLoopControl,
  keepsSource,
  watchScope,
} from '../../../shared/pipeline/index.ts';
import { CANCELLED } from '../actions/index.ts';
import { createLoops, executionBudget, ExecutionLimitError } from '../loops/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { explainFailure } from '../safe-fs/index.ts';
import { applySet, initialVariables, withScope } from '../variables/index.ts';
import { TemplateError } from '../template/index.ts';
import { previewCommand, previewNode } from './step.ts';
import type { FilePreview, PreviewStep } from './types.ts';
import { VirtualFiles } from './virtual-files.ts';

interface PreviewFile {
  original: string;
  copied?: boolean;
  zipped?: boolean;
  converted?: boolean;
  commandOutput?: boolean;
  redated?: boolean;
}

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
    const currentFiles = new Map<string, PreviewFile>([[source, { original: source }]]);
    let changed = false;
    const extracted: Record<string, string> = {};

    const budget = executionBudget(pipeline);
    const scope = { variables: initialVariables(pipeline), measure: budget.measure };
    const loops = createLoops({
      pipeline,
      scope,
      allowedDirs,
      budget,
      isStopped: shouldStop,
      listFolder: (path) => files.folder(path, allowedDirs, shouldStop),
      isGone: (path) => files.isGone(path),
    });

    await withScope(scope, async () => {
      try {
        await assertSource(source, files);

        while (true) {
          const cursor = loops.resume(node, current);
          current = cursor.path;
          node = cursor.node;

          if (node === undefined || shouldStop()) {
            break;
          }

          const active = node;
          const file: PreviewFile = currentFiles.get(current) ?? {
            original: await files.originalOf(current),
          };

          try {
            if (isLoop(node)) {
              const iteration = await loops.advance(node, current, file.original);

              steps.push({ operation: node.type, to: current });
              current = iteration.path;
              node = iteration.node;

              continue;
            }

            if (isLoopControl(node)) {
              loops.jump(node);
              steps.push({ operation: node.type, to: current });
              node = undefined;

              continue;
            }

            if (file.redated && usesDate(node)) {
              throw new Error('수정일을 바꾼 뒤 날짜를 쓰는 단계의 결과는 실행해야 알 수 있습니다');
            }

            if (isBranch(node)) {
              if (file.zipped) {
                throw new Error('압축 뒤의 조건 결과는 실행해야 알 수 있습니다');
              }

              if (file.converted) {
                throw new Error('파일을 변환한 뒤의 조건 결과는 실행해야 알 수 있습니다');
              }

              if (file.commandOutput) {
                throw new Error('명령 결과의 조건은 실행해야 알 수 있습니다');
              }

              const branch = await previewCondition(
                node,
                current,
                file.original,
                folder,
                allowedDirs,
                file.copied === true,
              );
              const { port, operation, values } = branch;

              Object.assign(extracted, values);
              Object.assign(scope.variables, values);

              steps.push({ operation, to: current });
              node = nextNode(pipeline, node, port);

              continue;
            }

            if (node.type === 'set') {
              await applySet(pipeline, node, current, scope, file.original);
              steps.push({ operation: 'set', to: current });
              node = nextNode(pipeline, node);

              continue;
            }

            if (node.type === 'stop') {
              const message = await stopMessage(node, current, file.original);

              if (node.options.status === 'failure') {
                throw new Error(message || '실행 끝내기 노드에서 실패로 끝났습니다');
              }

              steps.push({ operation: 'stop', to: current, message });

              break;
            }

            if (node.type === 'wait') {
              await waitSeconds(node, current, file.original);
              steps.push({ operation: 'wait', to: current });
              node = nextNode(pipeline, node);

              continue;
            }

            const resolved = resolveNode(node, extracted);

            if (node.type === 'command') {
              const step = await previewCommand(
                resolved,
                current,
                file.original,
                allowedDirs,
                files,
              );

              if (step.to !== current) {
                changed = true;
                currentFiles.set(step.to, { ...file, commandOutput: true });
              }

              current = step.to;
              steps.push(step);
              node = nextNode(pipeline, node);

              continue;
            }

            const to = await previewNode(resolved, current, file.original, allowedDirs, files);

            steps.push({ operation: node.type, to });
            changed ||= to !== current || node.type === 'trash' || node.type === 'setDate';

            if (!keepsSource(node) && node.type !== 'appendRecord') {
              const converted =
                file.converted ||
                ['convertEncoding', 'imageConvert', 'imageResize', 'stripMetadata'].includes(
                  node.type,
                );

              currentFiles.set(to, {
                ...file,
                copied: file.copied || node.type === 'copy',
                zipped: file.zipped || node.type === 'zip',
                redated: file.redated || node.type === 'setDate',
                converted,
              });
              current = to;
            }

            node = nextNode(pipeline, node);
          } catch (error) {
            loops.fail(active);

            const handler = nextNode(pipeline, active, ERROR_PORT);
            const reachedLimit =
              error instanceof ExecutionLimitError ||
              (error instanceof TemplateError && error.kind === 'limit');

            if (handler === undefined || reachedLimit || (error as Error).message === CANCELLED) {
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
        preview.reachedLimit =
          error instanceof ExecutionLimitError ||
          (error instanceof TemplateError && error.kind === 'limit');
      }
    });

    if (budget.iterations > 0) {
      preview.iterations = budget.iterations;
      preview.changed = changed;
    }

    preview.collided = files.collisions > collisionsBefore;

    previews.push(preview);
  }

  return previews;
}
