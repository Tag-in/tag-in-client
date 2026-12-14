import { executeCommand, type CommandHost, type CommandOptions } from '../actions/index.ts';
import { pathKey } from '../path-check/index.ts';
import { describeFile, type RunLog, type SeenFile } from '../run-log/index.ts';

interface CommandStep {
  pipelineId: string;
  stepId: number;
  from: string;
  options: CommandOptions;
  allowedDirs: readonly string[];
  log: RunLog;
  commands: CommandHost;
}

function isChanged(before: SeenFile, after: SeenFile): boolean {
  return before.size !== after.size || before.modifiedAt !== after.modifiedAt;
}

export async function runCommandStep(step: CommandStep): Promise<string> {
  const { pipelineId, stepId, from, options, allowedDirs, log, commands } = step;
  const before = await describeFile(from);

  if (!before) {
    throw new Error(`원본이 없습니다: ${from}`);
  }

  async function recordPlacement(to: string, content = from): Promise<void> {
    const placed = await describeFile(content);

    if (!before || !placed) {
      throw new Error(`결과 파일이 없습니다: ${content}`);
    }

    const key = await pathKey(to);
    const { size, modifiedAt } = placed;

    log.recordOutput(pipelineId, before, { key, size, modifiedAt });
    log.planStep(stepId, { to, size, modifiedAt });
  }

  const to = await executeCommand(from, options, allowedDirs, commands, recordPlacement, (output) =>
    log.saveCommandOutput(stepId, output),
  );

  if (to === undefined) {
    const after = await describeFile(from);

    if (after && isChanged(before, after)) {
      log.recordOutput(pipelineId, before, after);
    }

    log.finishStep(stepId, { size: after?.size ?? 0, modifiedAt: after?.modifiedAt ?? 0 });

    return from;
  }

  const result = await describeFile(to);

  if (!result) {
    throw new Error(`결과 파일이 없습니다: ${to}`);
  }

  const { size, modifiedAt } = result;

  log.finishStep(stepId, { to, size, modifiedAt });

  return to;
}
