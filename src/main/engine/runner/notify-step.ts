import { fileValues, render } from '../template/index.ts';
import type { Effects } from './types.ts';

export async function runNotifyStep(
  title: string,
  path: string,
  message: string,
  { notify }: Effects,
): Promise<void> {
  const values = await fileValues(path);

  notify?.(title, render(message, { ...values, counter: '' }, '문구'));
}
