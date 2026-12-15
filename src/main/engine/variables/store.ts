import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { jsonText, type Value } from '../../../shared/expression/index.ts';
import { persistedValue } from '../../../shared/pipeline/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { writeAtomic } from '../safe-fs/index.ts';
import { initialVariables, persistentNames } from './initial.ts';

export interface LoadedVariables {
  values: Record<string, Value>;
  notice?: string;
}

export interface VariableStore {
  load(pipeline: Pipeline): Promise<LoadedVariables>;
  save(pipeline: Pipeline, values: Record<string, Value>): Promise<void>;
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

async function readStored(path: string): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
    const isObject = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);

    return isObject ? (parsed as Record<string, unknown>) : undefined;
  } catch (error) {
    if (isMissing(error)) {
      return {};
    }

    return undefined;
  }
}

export function createVariableStore(directory: string): VariableStore {
  function fileOf(pipeline: Pipeline): string {
    return join(directory, `${encodeURIComponent(pipeline.id)}.json`);
  }

  return {
    async load(pipeline) {
      const values = initialVariables(pipeline);
      const names = persistentNames(pipeline);

      if (names.length === 0) {
        return { values };
      }

      const stored = await readStored(fileOf(pipeline));

      if (stored === undefined) {
        return { values, notice: '저장된 변수 파일이 깨져 초기값으로 돌아갑니다' };
      }

      const reset: string[] = [];

      for (const name of names) {
        if (!Object.hasOwn(stored, name)) {
          continue;
        }

        const restored = persistedValue(pipeline.variables![name], stored[name]);

        if (restored === undefined) {
          reset.push(name);
        } else {
          values[name] = restored;
        }
      }

      if (reset.length > 0) {
        return {
          values,
          notice: `저장된 값이 선언과 달라 초기값으로 돌아갑니다: ${reset.join(', ')}`,
        };
      }

      return { values };
    },

    async save(pipeline, values) {
      const names = persistentNames(pipeline);

      if (names.length === 0) {
        return;
      }

      const stored: Record<string, unknown> = {};

      for (const name of names) {
        stored[name] = JSON.parse(jsonText(values[name]));
      }

      await writeAtomic(fileOf(pipeline), JSON.stringify(stored, null, 2));
    },
  };
}
