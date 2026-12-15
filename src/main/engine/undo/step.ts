import { pathKey } from '../path-check/index.ts';
import { describeFile, isSameContent, type RunLog, type StepRecord } from '../run-log/index.ts';
import { moveFile, setModifiedTime, trashFile, trashFolder, type Trash } from '../safe-fs/index.ts';
import type { UndoResult } from './types.ts';

const KEEPS_SOURCE = new Set([
  'command',
  'convertEncoding',
  'imageConvert',
  'imageResize',
  'stripMetadata',
  'copy',
  'zip',
  'unzip',
]);

export interface UndoContext {
  pipelineId: string;
  allowedDirs: readonly string[];
  log: RunLog;
  trash: Trash;
  result: UndoResult;
}

async function matches(path: string, step: StepRecord): Promise<boolean> {
  const file = await describeFile(path);

  return file !== undefined && isSameContent(file, step);
}

async function restore(current: string, original: string, context: UndoContext): Promise<string> {
  const { pipelineId, allowedDirs, log } = context;

  return moveFile(current, original, allowedDirs, async (path) => {
    const source = await describeFile(current);

    if (!source) {
      throw new Error(`결과 파일이 없습니다: ${current}`);
    }

    const key = await pathKey(path);

    log.recordOutput(pipelineId, source, { ...source, key });
  });
}

async function revert(step: StepRecord, current: string, context: UndoContext): Promise<void> {
  const { allowedDirs, log, trash, result } = context;
  const { operation, from } = step;

  if (KEEPS_SOURCE.has(operation)) {
    const discardResult = operation === 'unzip' ? trashFolder : trashFile;

    await discardResult(current, allowedDirs, trash);
    log.markStepUndone(step);
    result.undone.push({ operation, from: current });

    return;
  }

  const restored = await restore(current, from, context);

  log.markStepUndone(step, restored);
  result.undone.push({ operation, from: current, to: restored });
}

async function confirmRestored(step: StepRecord, { log }: UndoContext): Promise<void> {
  const { from, status } = step;
  const isNeverTrashed = status === 'failed' && (await describeFile(from)) !== undefined;

  if (!isNeverTrashed && !(await matches(from, step))) {
    throw new Error(`휴지통에서 직접 복원한 뒤 다시 되돌려 주세요: ${from}`);
  }

  log.markStepUndone(step);
}

async function restoreDate(step: StepRecord, path: string, context: UndoContext): Promise<void> {
  const { pipelineId, allowedDirs, log, result } = context;
  const previous = log.previousDate(step.id);
  const file = await describeFile(path);
  const isUntouched = file && isSameContent(file, { size: step.size, modifiedAt: previous ?? 0 });

  if (isUntouched) {
    log.markStepUndone(step);

    return;
  }

  if (previous === undefined || !file || !isSameContent(file, step)) {
    throw new Error(`결과 파일이 바뀌었거나 없습니다: ${path}`);
  }

  log.recordOutput(pipelineId, file, { ...file, modifiedAt: previous });
  await setModifiedTime(path, previous, allowedDirs);
  log.markStepUndone(step);
  result.undone.push({ operation: step.operation, from: path, to: path });
}

export async function undoStep(step: StepRecord, context: UndoContext): Promise<void> {
  const { log, result } = context;
  const { operation, from, to, status } = step;

  if (operation === 'trash') {
    await confirmRestored(step, context);

    return;
  }

  if (to === undefined) {
    return;
  }

  if (operation === 'setDate') {
    await restoreDate(step, to, context);

    return;
  }

  if (await matches(to, step)) {
    await revert(step, to, context);

    return;
  }

  const isMove = !KEEPS_SOURCE.has(operation);
  const current = await describeFile(to);
  const hasOriginal = await matches(from, step);

  if (isMove && !current && hasOriginal) {
    log.markStepUndone(step, from);

    return;
  }

  if (status === 'failed') {
    const isOriginalKept = !isMove || (await describeFile(from)) !== undefined;

    if (!current) {
      return;
    }

    if (isOriginalKept) {
      result.notices.push(`실패한 단계가 남긴 파일일 수 있어 그대로 둡니다: ${to}`);

      return;
    }
  }

  const reason = current ? '결과 파일이 바뀌었습니다' : '결과 파일이 없습니다';

  throw new Error(`${reason}: ${to}`);
}
