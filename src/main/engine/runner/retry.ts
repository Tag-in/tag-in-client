import { ERROR_PORT, isLoop, keepsSource, outputsOf } from '../../../shared/pipeline/index.ts';
import { loadCalls, lockVariables } from '../functions/index.ts';
import { refuseCommand, type CommandHost } from '../actions/index.ts';
import { conditionPort, isBranch } from '../condition/index.ts';
import { firstNode, nextNode, type Pipeline, type PipelineNode } from '../pipeline/index.ts';
import {
  describeFile,
  isSameContent,
  type RunLog,
  type RunRecord,
  type StepRecord,
} from '../run-log/index.ts';
import type { Trash } from '../safe-fs/index.ts';
import { authorizeCommands, buildContext, loadScope, runSteps } from './run.ts';
import { refuseTrash } from './trash-step.ts';
import type { RunControl, RunResult } from './types.ts';

function findFailedRun(runId: number, pipelineId: string, log: RunLog): RunRecord {
  const run = log.findRun(runId);

  if (!run) {
    throw new Error(`없는 실행 번호입니다: ${runId}`);
  }

  if (run.status !== 'failed') {
    throw new Error(`실패한 실행만 재시도할 수 있습니다: ${runId}`);
  }

  if (run.pipelineId !== pipelineId) {
    throw new Error(`다른 파이프라인의 실행입니다: ${run.pipelineId}`);
  }

  return run;
}

interface Progress {
  next: PipelineNode | undefined;
  caught?: { message: string; nodeId: string };
  previous?: StepRecord;
  path?: string;
}

function followSteps(pipeline: Pipeline, finished: readonly StepRecord[]): Progress {
  let node = firstNode(pipeline);
  let previous: StepRecord | undefined;
  let path: string | undefined;
  let caught: Progress['caught'];

  for (const step of finished) {
    if (step.status === 'failed') {
      if (!node || node.id !== step.nodeId) {
        throw new Error(`끝난 단계가 지금 파이프라인과 다릅니다: ${step.nodeId}`);
      }

      caught = { message: step.error ?? '', nodeId: step.nodeId };
      node = nextNode(pipeline, node, ERROR_PORT);

      continue;
    }

    const isCondition = node !== undefined && isBranch(node);
    const port = isCondition ? conditionPort(step.operation) : undefined;
    const hasPort = port !== undefined && node !== undefined && outputsOf(node).includes(port);
    const isSameKind = isCondition ? hasPort : node?.type === step.operation;

    if (!node || node.id !== step.nodeId || !isSameKind) {
      throw new Error(`끝난 단계가 지금 파이프라인과 다릅니다: ${step.nodeId}`);
    }

    if (step.to !== undefined) {
      previous = step;
      path = keepsSource(node) ? step.from : step.to;
    }

    node = nextNode(pipeline, node, port);
  }

  return { next: node, previous, path, caught };
}

async function assertUnchanged(
  path: string,
  previous: StepRecord | undefined,
  planned: string | undefined,
): Promise<void> {
  const file = await describeFile(path);

  if (!file) {
    const hint = planned === undefined ? '' : ` (옮기려던 경로: ${planned})`;

    throw new Error(`파일이 없습니다: ${path}${hint}`);
  }

  if (previous && !isSameContent(file, previous)) {
    throw new Error(`파일이 바뀌었습니다: ${path}`);
  }
}

export async function retryRun(
  runId: number,
  pipeline: Pipeline,
  allowedDirs: readonly string[],
  log: RunLog,
  trash: Trash = refuseTrash,
  commands: CommandHost = refuseCommand,
  control: RunControl = {},
): Promise<RunResult> {
  const snapshot = structuredClone(pipeline);
  const run = findFailedRun(runId, snapshot.id, log);
  const steps = log.stepsOf(runId);

  if (steps.some((step) => step.status === 'undone')) {
    throw new Error(`일부를 되돌린 실행은 재시도할 수 없습니다: ${runId}`);
  }

  if (steps.some((step) => step.operation === 'call')) {
    throw new Error('함수를 호출한 실행은 중간 단계부터 재시도할 수 없습니다');
  }

  if (steps.some((step) => step.operation === 'unzip' && step.status === 'succeeded')) {
    throw new Error('해제 후 파일별 처리를 시작한 실행은 중간 단계부터 재시도할 수 없습니다');
  }

  const finished = steps.filter((step, index) => {
    if (step.status === 'succeeded') {
      return true;
    }

    const following = steps[index + 1];

    return step.status === 'failed' && following !== undefined && following.nodeId !== step.nodeId;
  });
  const loopIds = new Set(snapshot.nodes.filter(isLoop).map(({ id }) => id));
  const enteredLoop = finished.some(
    (step) => step.status === 'succeeded' && loopIds.has(step.nodeId),
  );

  if (enteredLoop) {
    throw new Error('반복에 들어간 실행은 중간 단계부터 재시도할 수 없습니다');
  }

  const progress = followSteps(snapshot, finished);
  const { next, previous, caught } = progress;
  const path = progress.path ?? run.sourcePath;
  const lastStep = steps.at(-1);
  const planned = lastStep?.status === 'failed' ? lastStep.to : undefined;

  const catalog = await loadCalls(snapshot, control.readPipeline);

  return lockVariables(catalog, async () => {
    await assertUnchanged(path, previous, planned);
    await authorizeCommands(snapshot, commands);
    log.resumeRun(runId);
    control.onStart?.(runId);

    const extracted = log.extractedOf(runId);
    const scope = await loadScope(snapshot, control);
    Object.assign(scope.variables, extracted);

    if (caught !== undefined) {
      scope.variables.error = caught.message;
      scope.variables.errorNode = caught.nodeId;
    }

    const context = buildContext(
      snapshot,
      run.sourcePath,
      runId,
      allowedDirs,
      log,
      trash,
      commands,
      control,
      extracted,
      scope,
    );

    return runSteps(context, next, path, catalog);
  });
}
