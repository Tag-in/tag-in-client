import {
  chooseBranch,
  chooseDuplicateBranch,
  chooseExtractBranch,
  isBranch,
  resolveNode,
  readFactsFor,
  type Branch,
} from '../condition/index.ts';
import { keepsSource, watchScope } from '../../../shared/pipeline/index.ts';
import {
  CANCELLED,
  refuseCommand,
  type CommandHost,
  type CommandOptions,
  type RecordOptions,
} from '../actions/index.ts';
import { assertAllowed, pathKey } from '../path-check/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { currentRuntime } from '../runtime/index.ts';
import { explainFailure, type Trash } from '../safe-fs/index.ts';
import { TemplateError } from '../template/index.ts';
import {
  applySet,
  initialVariables,
  persistentNames,
  serial,
  withScope,
  type RunScope,
} from '../variables/index.ts';
import { executeNode } from './action.ts';
import { runCommandStep } from './command-step.ts';
import { runDateStep } from './date-step.ts';
import { isHeavy, withHeavySlot } from './heavy-gate.ts';
import { runNotifyStep } from './notify-step.ts';
import { runRecordStep } from './record-step.ts';
import { RunLimitError } from './run-limit-error.ts';
import { refuseTrash, runTrashStep } from './trash-step.ts';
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

async function recordPlacement(
  pipelineId: string,
  stepId: number,
  from: string,
  to: string,
  content: string,
  log: RunLog,
): Promise<void> {
  const source = await describeFile(from);
  const placed = content === from ? source : await describeFile(content);

  if (!source || !placed) {
    throw new Error(`원본이 없습니다: ${from}`);
  }

  const key = await pathKey(to);

  const { size, modifiedAt } = placed;

  log.recordOutput(pipelineId, source, { key, size, modifiedAt });
  log.planStep(stepId, { to, size, modifiedAt });
}

async function testCondition(
  node: PipelineNode,
  path: string,
  watchFolder: string,
  allowedDirs: readonly string[],
): Promise<Branch> {
  await assertAllowed(path, allowedDirs);

  if (node.type === 'extract') {
    return chooseExtractBranch(node, path);
  }

  if (node.type === 'duplicate') {
    return chooseDuplicateBranch(node, path, allowedDirs);
  }

  const facts = await readFactsFor(node, path, watchFolder);

  return chooseBranch(node, facts);
}

function limitHeavy<Result>(
  node: PipelineNode,
  control: RunControl,
  task: () => Promise<Result>,
): Promise<Result> {
  if (isHeavy(node.type)) {
    return withHeavySlot(control.signal, task);
  }

  return task();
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

export function runPipeline(
  pipeline: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash = refuseTrash,
  commands: CommandHost = refuseCommand,
  control: RunControl = {},
): Promise<RunResult> {
  const snapshot = structuredClone(pipeline);
  const start = () =>
    startPipeline(snapshot, sourcePath, allowedDirs, log, trash, commands, control);

  if (persistentNames(snapshot).length === 0) {
    return start();
  }

  return serial(snapshot.id, start);
}

async function startPipeline(
  snapshot: Pipeline,
  sourcePath: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
  commands: CommandHost,
  control: RunControl,
): Promise<RunResult> {
  assertWithinLimit(snapshot.id, log);
  await authorizeCommands(snapshot, commands);

  const source = await describeFile(sourcePath).catch(() => undefined);
  const runId = log.startRun(snapshot.id, sourcePath, source);
  const first = firstNode(snapshot);
  const scope = await loadScope(snapshot, control);

  control.onStart?.(runId);

  return runSteps(
    snapshot,
    first,
    runId,
    sourcePath,
    allowedDirs,
    log,
    trash,
    commands,
    control,
    {},
    scope,
  );
}

export function runSteps(
  pipeline: Pipeline,
  start: PipelineNode | undefined,
  runId: number,
  startPath: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
  commands: CommandHost,
  control: RunControl,
  extracted: Record<string, string>,
  scope: RunScope,
): Promise<RunResult> {
  return withScope(scope, () =>
    walkSteps(
      pipeline,
      start,
      runId,
      startPath,
      allowedDirs,
      log,
      trash,
      commands,
      control,
      extracted,
      scope,
    ),
  );
}

async function walkSteps(
  pipeline: Pipeline,
  start: PipelineNode | undefined,
  runId: number,
  startPath: string,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash,
  commands: CommandHost,
  control: RunControl,
  extracted: Record<string, string>,
  scope: RunScope,
): Promise<RunResult> {
  let node = start;
  let currentPath = startPath;
  let pending: TraceEvent | undefined;

  function finishTrace(): void {
    if (pending !== undefined) {
      control.onTrace?.({ ...pending, to: currentPath });
      pending = undefined;
    }
  }

  while (node) {
    finishTrace();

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

      const from = currentPath;

      if (isBranch(node)) {
        const { folder } = watchScope(pipeline);
        const branch = node;
        const { port, operation, values } = await limitHeavy(branch, control, () =>
          testCondition(branch, from, folder, allowedDirs),
        );

        log.passStep(stepId, operation);
        pending = { ...pending, port };

        if (values !== undefined) {
          log.saveExtracted(stepId, values);
          Object.assign(extracted, values);
          Object.assign(scope.variables, values);
        }

        node = nextNode(pipeline, node, port);

        continue;
      }

      const resolved = resolveNode(node, extracted);

      if (node.type === 'set') {
        await applySet(pipeline, node, from, scope);

        const file = await describeFile(from);

        log.finishStep(stepId, { size: file?.size ?? 0, modifiedAt: file?.modifiedAt ?? 0 });
        node = nextNode(pipeline, node);

        continue;
      }

      if (node.type === 'trash') {
        await runTrashStep(pipeline.id, stepId, from, allowedDirs, log, trash);
        node = nextNode(pipeline, node);

        continue;
      }

      if (node.type === 'setDate') {
        const basis = node.options.basis as string;
        const step = { pipelineId: pipeline.id, stepId, path: from, basis, allowedDirs, log };

        await runDateStep(step);
        node = nextNode(pipeline, node);

        continue;
      }

      if (node.type === 'notify' || node.type === 'open') {
        if (node.type === 'open') {
          control.reveal?.(from);
        } else {
          await runNotifyStep(pipeline.name, from, resolved.options.message as string, control);
        }

        const file = await describeFile(from);

        log.finishStep(stepId, { size: file?.size ?? 0, modifiedAt: file?.modifiedAt ?? 0 });
        node = nextNode(pipeline, node);

        continue;
      }

      if (node.type === 'appendRecord') {
        const options = resolved.options as unknown as RecordOptions;
        const step = { pipelineId: pipeline.id, stepId, path: from, options, allowedDirs, log };

        await runRecordStep(step);
        node = nextNode(pipeline, node);

        continue;
      }

      if (node.type === 'command') {
        const commandStep = {
          pipelineId: pipeline.id,
          stepId,
          from,
          options: resolved.options as unknown as CommandOptions,
          allowedDirs,
          log,
          commands,
        };

        currentPath = await limitHeavy(node, control, () => runCommandStep(commandStep));
        node = nextNode(pipeline, node);

        continue;
      }

      const { to } = await limitHeavy(node, control, () =>
        executeNode(resolved, from, allowedDirs, (path, content = from) =>
          recordPlacement(pipeline.id, stepId, from, path, content, log),
        ),
      );
      const result = await describeFile(to);

      if (!result) {
        throw new Error(`결과 파일이 없습니다: ${to}`);
      }

      const { size, modifiedAt } = result;

      log.finishStep(stepId, { to, size, modifiedAt });
      currentPath = keepsSource(node) ? from : to;
      node = nextNode(pipeline, node);
    } catch (error) {
      const failure = explainFailure(error as Error);
      const reason = error instanceof TemplateError ? `노드 '${nodeId}': ${failure}` : failure;

      control.onTrace?.({ ...pending, error: reason } as TraceEvent);
      pending = undefined;
      log.failStep(stepId, reason);
      log.finishRun(runId, 'failed');

      return { status: 'failed', error: reason };
    }
  }

  finishTrace();

  try {
    await control.variables?.save(pipeline, scope.variables);
  } catch (error) {
    const reason = `변수를 저장하지 못했습니다: ${explainFailure(error as Error)}`;

    log.finishRun(runId, 'failed');

    return { status: 'failed', error: reason };
  }

  log.finishRun(runId, 'succeeded');

  return { status: 'succeeded' };
}
