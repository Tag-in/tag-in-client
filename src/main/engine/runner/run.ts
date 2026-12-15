import {
  CANCELLED,
  TransferSkipped,
  refuseCommand,
  type CommandHost,
  type CommandOptions,
} from '../actions/index.ts';
import {
  ERROR_PORT,
  watchScope,
  functionTrigger,
  isLoop,
  isLoopControl,
} from '../../../shared/pipeline/index.ts';
import type { Value } from '../../../shared/expression/index.ts';
import {
  adoptVariables,
  callArguments,
  callTarget,
  loadCalls,
  lockVariables,
  saveVariables,
  stageVariables,
  storeReturn,
  type CallCatalog,
  type PendingVariables,
} from '../functions/index.ts';
import { createLoops, ExecutionLimitError, executionBudget } from '../loops/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { currentRuntime } from '../runtime/index.ts';
import { explainFailure, type Trash } from '../safe-fs/index.ts';
import { evaluateForFile, TemplateError } from '../template/index.ts';
import { initialVariables, withScope, type RunScope } from '../variables/index.ts';
import type { RunContext } from './context.ts';
import { RunLimitError } from './run-limit-error.ts';
import { executeStep } from './step.ts';
import { refuseTrash } from './trash-step.ts';
import type { RunControl, RunResult, TraceEvent } from './types.ts';

const RUN_WINDOW_MS = 10 * 60 * 1000;

function assertWithinLimit(pipelineId: string, log: RunLog): void {
  const since = new Date(Date.now() - RUN_WINDOW_MS);
  const { runLimit } = currentRuntime();

  if (log.countRunsSince(pipelineId, since) >= runLimit) {
    throw new RunLimitError(`10분에 ${runLimit}회를 넘어 실행하지 않습니다: ${pipelineId}`);
  }
}

export async function authorizeCommands(pipeline: Pipeline, commands: CommandHost): Promise<void> {
  const nodes = pipeline.nodes.filter((node) => node.type === 'command');

  for (const node of nodes) {
    await commands.authorize(node.options as unknown as CommandOptions);
  }
}

export async function loadScope(pipeline: Pipeline, control: RunControl): Promise<RunScope> {
  if (control.variables === undefined) {
    return { variables: initialVariables(pipeline) };
  }

  const { values, notice } = await control.variables.load(pipeline);

  if (notice !== undefined) {
    control.notify?.(pipeline.name, notice);
  }

  return { variables: values };
}

export async function runPipeline(
  pipeline: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash = refuseTrash,
  commands: CommandHost = refuseCommand,
  control: RunControl = {},
): Promise<RunResult> {
  const snapshot = structuredClone(pipeline);
  if (functionTrigger(snapshot) !== undefined) {
    throw new Error('함수 파이프라인은 호출 노드로만 실행할 수 있습니다');
  }

  const catalog = await loadCalls(snapshot, control.readPipeline);

  return lockVariables(catalog, () =>
    startPipeline(snapshot, sourcePath, allowedDirs, log, trash, commands, control, catalog),
  );
}

async function startPipeline(
  snapshot: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
  commands: CommandHost,
  control: RunControl,
  catalog: CallCatalog,
): Promise<RunResult> {
  assertWithinLimit(snapshot.id, log);
  await authorizeCommands(snapshot, commands);

  const source = await describeFile(sourcePath).catch(() => undefined);
  const runId = log.startRun(snapshot.id, sourcePath, source);
  const first = firstNode(snapshot);
  const scope = await loadScope(snapshot, control);

  control.onStart?.(runId);

  const context = buildContext(
    snapshot,
    sourcePath,
    runId,
    allowedDirs,
    log,
    trash,
    commands,
    control,
    {},
    scope,
  );

  return runSteps(context, first, sourcePath, catalog);
}

export function buildContext(
  pipeline: Pipeline,
  sourcePath: string,
  runId: number,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
  commands: CommandHost,
  control: RunControl,
  extracted: Record<string, string>,
  scope: RunScope,
): RunContext {
  return {
    pipeline,
    runId,
    sourcePath,
    watchFolder: watchScope(pipeline).folder,
    outputPipelineId: pipeline.id,
    allowedDirs,
    log,
    trash,
    commands,
    control,
    extracted,
    scope,
  };
}

type Budget = ReturnType<typeof executionBudget>;

interface Frame {
  budget: Budget;
  catalog: CallCatalog;
  pending: PendingVariables;
  depth: number;
}

interface WalkResult {
  path: string;
  value?: Value;
  stopped?: boolean;
  error?: Error;
  reason?: string;
}

export async function runSteps(
  context: RunContext,
  start: PipelineNode | undefined,
  startPath: string,
  catalog?: CallCatalog,
): Promise<RunResult> {
  const { pipeline, scope, control, log, runId } = context;
  const budget = executionBudget(pipeline);
  const targets = catalog ?? (await loadCalls(pipeline, control.readPipeline));
  const pending: PendingVariables = new Map();
  const frame = { budget, catalog: targets, pending, depth: 0 };
  const result = await walkSteps(context, start, startPath, frame);

  if (result.error !== undefined) {
    log.finishRun(runId, 'failed');

    return { status: 'failed', error: result.reason ?? explainFailure(result.error) };
  }

  stageVariables(pending, pipeline, scope);

  try {
    if (control.variables !== undefined) {
      await saveVariables(control.variables, pending, () => control.signal?.aborted === true);
    }
  } catch (error) {
    const message = (error as Error).message;
    const reason =
      message === CANCELLED
        ? message
        : `변수를 저장하지 못했습니다: ${explainFailure(error as Error)}`;

    log.finishRun(runId, 'failed');

    return { status: 'failed', error: reason };
  }

  log.finishRun(runId, 'succeeded');

  return { status: 'succeeded' };
}

async function invoke(
  context: RunContext,
  node: PipelineNode,
  path: string,
  frame: Frame,
): Promise<WalkResult> {
  const { control, pipeline, scope, commands } = context;
  const { budget, catalog, depth } = frame;

  budget.checkDepth(depth + 1);

  const target = callTarget(node, catalog);
  const args = await callArguments(node, target, path);
  const pending = new Map(frame.pending);

  stageVariables(pending, pipeline, scope);
  await authorizeCommands(target, commands);

  const loaded = await loadScope(target, control);
  const variables = { ...loaded.variables, ...pending.get(target), ...args };
  const child = { ...context, pipeline: target, extracted: {}, scope: { variables } };
  const result = await walkSteps(child, firstNode(target), path, {
    budget,
    catalog,
    pending,
    depth: depth + 1,
  });

  if (result.error === undefined) {
    if (!result.stopped) {
      try {
        storeReturn(pipeline, node, scope, result.value);
      } catch (error) {
        return { path: result.path, error: error as Error };
      }
    }

    stageVariables(pending, target, child.scope);

    adoptVariables(
      frame.pending,
      pending,
      pipeline,
      scope,
      result.stopped ? undefined : node.options.into,
    );
  }

  return result;
}

function catchableTarget(
  context: RunContext,
  node: PipelineNode,
  error: Error,
): PipelineNode | undefined {
  const isStopped =
    context.control.signal?.aborted === true ||
    context.commands.signal?.aborted === true ||
    error.message === CANCELLED;
  const reachedLimit = error instanceof TemplateError && error.kind === 'limit';

  if (
    isStopped ||
    reachedLimit ||
    error instanceof RunLimitError ||
    error instanceof ExecutionLimitError
  ) {
    return undefined;
  }

  return nextNode(context.pipeline, node, ERROR_PORT);
}

function walkSteps(
  context: RunContext,
  start: PipelineNode | undefined,
  startPath: string,
  frame: Frame,
): Promise<WalkResult> {
  const scope = { ...context.scope, measure: frame.budget.measure };

  return withScope(scope, () => walkFrame(context, start, startPath, frame));
}

async function walkFrame(
  context: RunContext,
  start: PipelineNode | undefined,
  startPath: string,
  frame: Frame,
): Promise<WalkResult> {
  const { budget } = frame;
  const { pipeline, runId, log, control, scope } = context;
  const isStopped = () => control.signal?.aborted === true;
  const loops = createLoops({
    pipeline,
    scope,
    allowedDirs: context.allowedDirs,
    budget,
    isStopped,
  });
  const batches: { depth: number; next: PipelineNode; paths: string[] }[] = [];
  let next = start;
  let finished = false;
  let currentPath = startPath;
  let pending: TraceEvent | undefined;

  function finishTrace(): void {
    if (pending !== undefined) {
      control.onTrace?.({ ...pending, to: currentPath });
      pending = undefined;
    }
  }

  while (!finished) {
    finishTrace();

    while (next === undefined && batches.length > 0) {
      const batch = batches.at(-1);

      if (!batch || batch.depth !== loops.depth) {
        break;
      }

      const path = batch.paths.pop();

      if (path === undefined) {
        batches.pop();

        continue;
      }

      next = batch.next;
      currentPath = path;
    }

    const cursor = loops.resume(next, currentPath);
    const { node } = cursor;
    currentPath = cursor.path;

    if (node === undefined) {
      break;
    }

    const nodeId = node.id;
    pending = { runId, nodeId, type: node.type, from: currentPath };
    const stepId = log.startStep({
      runId,
      nodeId: node.id,
      operation: node.type,
      from: currentPath,
    });

    try {
      if (control.signal?.aborted) {
        throw new Error(CANCELLED);
      }

      if (isLoop(node)) {
        const iteration = await loops.advance(node, currentPath);

        pending = { ...pending, port: iteration.port };
        log.passStep(stepId, node.type);
        next = iteration.node;
        currentPath = iteration.path;

        continue;
      }

      if (isLoopControl(node)) {
        while (batches.at(-1)?.depth === loops.depth) {
          batches.pop();
        }

        loops.jump(node);
        log.passStep(stepId, node.type);
        next = undefined;

        continue;
      }

      if (node.type === 'call') {
        const result = await invoke(context, node, currentPath, frame);
        currentPath = result.path;

        if (result.error !== undefined) {
          throw result.error;
        }

        log.passStep(stepId, 'call');
        next = nextNode(pipeline, node);
        finished = result.stopped === true;

        continue;
      }

      if (node.type === 'return') {
        const value = await evaluateForFile(String(node.options.value), currentPath, '반환값');

        log.passStep(stepId, 'return');
        finishTrace();

        return { path: currentPath, value };
      }

      const outcome = await executeStep(context, node, currentPath, stepId);

      if (outcome.port !== undefined) {
        pending = { ...pending, port: outcome.port };
      }

      currentPath = outcome.path;
      next = outcome.next;
      finished = node.type === 'stop';

      if (outcome.files && next) {
        batches.push({ depth: loops.depth, next, paths: outcome.files.reverse() });
        next = undefined;
      }
    } catch (error) {
      if (error instanceof TransferSkipped) {
        log.passStep(stepId, 'stop', error.message);
        finished = true;

        break;
      }

      loops.fail(node);

      const failure = explainFailure(error as Error);
      const reason = error instanceof TemplateError ? `노드 '${nodeId}': ${failure}` : failure;
      const handler = catchableTarget(context, node, error as Error);

      control.onTrace?.({ ...pending, error: reason } as TraceEvent);
      pending = undefined;
      log.failStep(stepId, reason);

      if (handler !== undefined) {
        scope.variables.error = reason;
        scope.variables.errorNode = nodeId;
        next = handler;

        continue;
      }

      return { path: currentPath, error: error as Error, reason };
    }
  }

  finishTrace();

  if (isStopped()) {
    const nodeId = start?.id ?? '';
    const stepId = log.startStep({ runId, nodeId, operation: 'stop', from: currentPath });

    log.failStep(stepId, CANCELLED);

    return { path: currentPath, error: new Error(CANCELLED), reason: CANCELLED };
  }

  return { path: currentPath, stopped: finished };
}
