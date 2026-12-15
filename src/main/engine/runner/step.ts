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
import { type CommandOptions, type RecordOptions } from '../actions/index.ts';
import { assertAllowed, pathKey } from '../path-check/index.ts';
import { nextNode, type PipelineNode } from '../pipeline/index.ts';
import { describeFile, type RunLog } from '../run-log/index.ts';
import { applySet } from '../variables/index.ts';
import { executeNode } from './action.ts';
import { runCommandStep } from './command-step.ts';
import { runDateStep } from './date-step.ts';
import { isHeavy, withHeavySlot } from './heavy-gate.ts';
import { runNotifyStep } from './notify-step.ts';
import { runRecordStep } from './record-step.ts';
import { runTrashStep } from './trash-step.ts';
import type { RunContext, StepOutcome } from './context.ts';
import type { RunControl } from './types.ts';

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

async function runPlainStep(
  context: RunContext,
  node: PipelineNode,
  from: string,
  stepId: number,
): Promise<StepOutcome> {
  const { pipeline, allowedDirs, log, trash, commands, control, extracted, scope } = context;
  const resolved = resolveNode(node, extracted);

  if (node.type === 'set') {
    await applySet(pipeline, node, from, scope);

    const file = await describeFile(from);

    log.finishStep(stepId, { size: file?.size ?? 0, modifiedAt: file?.modifiedAt ?? 0 });

    return { next: nextNode(pipeline, node), path: from };
  }

  if (node.type === 'trash') {
    await runTrashStep(pipeline.id, stepId, from, allowedDirs, log, trash);

    return { next: nextNode(pipeline, node), path: from };
  }

  if (node.type === 'setDate') {
    const basis = node.options.basis as string;
    const step = { pipelineId: pipeline.id, stepId, path: from, basis, allowedDirs, log };

    await runDateStep(step);

    return { next: nextNode(pipeline, node), path: from };
  }

  if (node.type === 'notify' || node.type === 'open') {
    if (node.type === 'open') {
      control.reveal?.(from);
    } else {
      await runNotifyStep(pipeline.name, from, resolved.options.message as string, control);
    }

    const file = await describeFile(from);

    log.finishStep(stepId, { size: file?.size ?? 0, modifiedAt: file?.modifiedAt ?? 0 });

    return { next: nextNode(pipeline, node), path: from };
  }

  if (node.type === 'appendRecord') {
    const options = resolved.options as unknown as RecordOptions;
    const step = { pipelineId: pipeline.id, stepId, path: from, options, allowedDirs, log };

    await runRecordStep(step);

    return { next: nextNode(pipeline, node), path: from };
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

    const path = await limitHeavy(node, control, () => runCommandStep(commandStep));

    return { next: nextNode(pipeline, node), path };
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

  return { next: nextNode(pipeline, node), path: keepsSource(node) ? from : to };
}

export async function executeStep(
  context: RunContext,
  node: PipelineNode,
  from: string,
  stepId: number,
): Promise<StepOutcome> {
  const { pipeline, allowedDirs, log, control, extracted, scope } = context;

  if (isBranch(node)) {
    const { folder } = watchScope(pipeline);
    const { port, operation, values } = await limitHeavy(node, control, () =>
      testCondition(node, from, folder, allowedDirs),
    );

    log.passStep(stepId, operation);

    if (values !== undefined) {
      log.saveExtracted(stepId, values);
      Object.assign(extracted, values);
      Object.assign(scope.variables, values);
    }

    return { next: nextNode(pipeline, node, port), path: from, port };
  }

  return runPlainStep(context, node, from, stepId);
}
