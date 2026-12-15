import { lstat } from 'node:fs/promises';
import {
  chooseBranch,
  hasTrashCondition,
  matchesTrashCondition,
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
  functionTrigger,
  isLoop,
  isLoopControl,
  keepsSource,
  watchScope,
} from '../../../shared/pipeline/index.ts';
import type { Value } from '../../../shared/expression/index.ts';
import {
  adoptVariables,
  callArguments,
  callTarget,
  stageVariables,
  storeReturn,
  type CallCatalog,
  type PendingVariables,
} from '../functions/index.ts';
import { CANCELLED, relativeFolder, TransferSkipped, unmatchedTrash } from '../actions/index.ts';
import { createLoops, executionBudget, ExecutionLimitError } from '../loops/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { explainFailure } from '../safe-fs/index.ts';
import { applySet, initialVariables, withScope } from '../variables/index.ts';
import { evaluateForFile, TemplateError } from '../template/index.ts';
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
  catalog: CallCatalog = new Map([[pipeline.id, pipeline]]),
): Promise<FilePreview[]> {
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
    let failedNodeId: string | undefined;
    const currentFiles = new Map<string, PreviewFile>([[source, { original: source }]]);
    let changed = false;

    const budget = executionBudget(pipeline);
    interface PreviewReturn {
      value?: Value;
      stopped?: boolean;
    }

    async function walk(
      activePipeline: Pipeline,
      depth: number,
      pending: PendingVariables,
      args: Record<string, Value> = {},
      complete?: (value: Value | undefined) => void,
    ): Promise<PreviewReturn> {
      const { folder } = watchScope(activePipeline);
      const extracted: Record<string, string> = {};
      const variables = {
        ...initialVariables(activePipeline),
        ...pending.get(activePipeline),
        ...args,
      };
      const scope = { variables, measure: budget.measure };
      const loops = createLoops({
        pipeline: activePipeline,
        scope,
        allowedDirs,
        budget,
        isStopped: shouldStop,
        listFolder: (path) => files.folder(path, allowedDirs, shouldStop),
        isGone: (path) => files.isGone(path),
      });
      let node = firstNode(activePipeline);
      let result: PreviewReturn = {};

      await withScope(scope, async () => {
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

            if (isBranch(node) || hasTrashCondition(node)) {
              if (file.zipped) {
                throw new Error('압축 뒤의 조건 결과는 실행해야 알 수 있습니다');
              }

              if (file.converted) {
                throw new Error('파일을 변환한 뒤의 조건 결과는 실행해야 알 수 있습니다');
              }

              if (file.commandOutput) {
                throw new Error('명령 결과의 조건은 실행해야 알 수 있습니다');
              }
            }

            if (hasTrashCondition(node)) {
              await assertAllowed(current, allowedDirs);

              const facts = await readFactsFor(node, current, folder, file.original);
              const createdAt = file.copied === true ? new Date() : facts.createdAt;

              if (!matchesTrashCondition(node, { ...facts, createdAt })) {
                throw unmatchedTrash(node, current);
              }
            }

            if (isBranch(node)) {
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
              node = nextNode(activePipeline, node, port);

              continue;
            }

            if (node.type === 'call') {
              budget.checkDepth(depth + 1);

              const target = callTarget(node, catalog);
              const values = await callArguments(node, target, current, file.original);
              const staged = new Map(pending);

              stageVariables(staged, activePipeline, scope);

              const returned = await walk(target, depth + 1, staged, values, (value) =>
                storeReturn(activePipeline, active, scope, value),
              );
              adoptVariables(
                pending,
                staged,
                activePipeline,
                scope,
                returned.stopped ? undefined : node.options.into,
              );

              steps.push({ operation: 'call', to: current });

              if (returned.stopped) {
                result = returned;

                break;
              }

              node = nextNode(activePipeline, node);

              continue;
            }

            if (node.type === 'return') {
              const value = await evaluateForFile(
                String(node.options.value),
                current,
                '반환값',
                file.original,
              );

              steps.push({ operation: 'return', to: current });
              result = { value };

              break;
            }

            if (node.type === 'set') {
              await applySet(activePipeline, node, current, scope, file.original);
              steps.push({ operation: 'set', to: current });
              node = nextNode(activePipeline, node);

              continue;
            }

            if (node.type === 'stop') {
              const message = await stopMessage(node, current, file.original);

              if (node.options.status === 'failure') {
                throw new Error(message || '실행 끝내기 노드에서 실패로 끝났습니다');
              }

              steps.push({ operation: 'stop', to: current, message });
              result = { stopped: true };

              break;
            }

            if (node.type === 'wait') {
              await waitSeconds(node, current, file.original);
              steps.push({ operation: 'wait', to: current });
              node = nextNode(activePipeline, node);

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
              node = nextNode(activePipeline, node);

              continue;
            }

            const preserved =
              resolved.options.preservePath === true
                ? relativeFolder(watchScope(pipeline).folder, source)
                : '';
            const to = await previewNode(
              resolved,
              current,
              file.original,
              allowedDirs,
              files,
              preserved,
            );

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

            node = nextNode(activePipeline, node);

            if (active.type === 'unzip' && node) {
              steps.push({
                operation: 'stop',
                to,
                message: '해제 파일별 후속 작업은 실행해야 알 수 있습니다',
              });
              result = { stopped: true };

              break;
            }
          } catch (error) {
            if (error instanceof TransferSkipped) {
              steps.push({ operation: 'stop', to: current, message: error.message });
              result = { stopped: true };

              break;
            }

            loops.fail(active);

            const handler = nextNode(activePipeline, active, ERROR_PORT);
            const reachedLimit =
              error instanceof ExecutionLimitError ||
              (error instanceof TemplateError && error.kind === 'limit');

            if (handler === undefined || reachedLimit || (error as Error).message === CANCELLED) {
              failedNodeId ??= active.id;

              throw error;
            }

            failedNodeId = undefined;

            const failure = explainFailure(error as Error);
            const message =
              error instanceof TemplateError ? `노드 '${active.id}': ${failure}` : failure;

            steps.push({ operation: active.type, to: current, message, failedNodeId: active.id });
            scope.variables.error = message;
            scope.variables.errorNode = active.id;
            node = handler;
          }
        }
      });

      if (!result.stopped && !shouldStop()) {
        complete?.(result.value);
      }

      stageVariables(pending, activePipeline, scope);

      return result;
    }

    try {
      await assertSource(source, files);

      if (functionTrigger(pipeline) !== undefined) {
        throw new Error('함수의 미리보기는 이 함수를 호출하는 파이프라인에서 실행해 주세요');
      }

      await walk(pipeline, 0, new Map());
    } catch (error) {
      preview.error = explainFailure(error as Error);
      preview.failedNodeId = failedNodeId;
      preview.reachedLimit =
        error instanceof ExecutionLimitError ||
        (error instanceof TemplateError && error.kind === 'limit');
    }

    if (pipeline.nodes.some((node) => node.type === 'call')) {
      preview.changed = changed;
    }

    if (budget.iterations > 0) {
      preview.iterations = budget.iterations;
      preview.changed = changed;
    }

    preview.collided = files.collisions > collisionsBefore;

    previews.push(preview);
  }

  return previews;
}
