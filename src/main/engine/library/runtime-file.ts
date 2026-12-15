import { readFile } from 'node:fs/promises';
import { resolveRuntime } from '../../../shared/runtime/index.ts';
import { codeOf } from '../safe-fs/index.ts';
import { applyRuntime } from '../runtime/index.ts';
import { STORED_PREFERENCES } from './preferences.ts';

export async function applyRuntimeFile(path: string): Promise<void> {
  let text: string;

  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return;
    }

    throw error;
  }

  const json: unknown = JSON.parse(text);
  const stored = STORED_PREFERENCES.parse(json);

  applyRuntime(resolveRuntime(stored.execution));
}
