import {
  isWaitSeconds,
  WAIT_RANGE_MESSAGE,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';
import { evaluateForFile, fileValues, render } from '../template/index.ts';

export async function waitSeconds(
  node: PipelineNode,
  path: string,
  statPath = path,
): Promise<number> {
  const value = await evaluateForFile(node.options.seconds as string, path, '대기 시간', statPath);

  if (!isWaitSeconds(value)) {
    throw new Error(WAIT_RANGE_MESSAGE);
  }

  return value;
}

export async function stopMessage(
  node: PipelineNode,
  path: string,
  statPath = path,
): Promise<string | undefined> {
  const { message } = node.options;

  if (typeof message !== 'string') {
    return undefined;
  }

  const values = await fileValues(path, statPath);

  return render(message, { ...values, counter: '' }, '메시지');
}
