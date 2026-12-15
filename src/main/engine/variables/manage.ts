import { jsonText } from '../../../shared/expression/index.ts';
import { initialValue, persistedValue } from '../../../shared/pipeline/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { persistentNames } from './initial.ts';
import { serial } from './lock.ts';
import type { VariableStore } from './store.ts';

function declarationOf(pipeline: Pipeline, name: string) {
  const declaration = pipeline.variables?.[name];

  if (declaration === undefined || declaration.persistent !== true) {
    throw new Error(`지속 변수가 아닙니다: ${name}`);
  }

  return declaration;
}

export async function readPersistent(
  store: VariableStore,
  pipeline: Pipeline,
): Promise<Record<string, string>> {
  const { values } = await store.load(pipeline);
  const shown: Record<string, string> = {};

  for (const name of persistentNames(pipeline)) {
    shown[name] = jsonText(values[name]);
  }

  return shown;
}

export async function writePersistent(
  store: VariableStore,
  pipeline: Pipeline,
  name: string,
  json: string,
): Promise<void> {
  const declaration = declarationOf(pipeline, name);

  await serial(pipeline.id, async () => {
    const restored = persistedValue(declaration, JSON.parse(json));

    if (restored === undefined) {
      throw new Error(`값이 변수의 타입(${declaration.type})과 다르거나 상한을 넘습니다`);
    }

    const { values } = await store.load(pipeline);

    values[name] = restored;
    await store.save(pipeline, values);
  });
}

export async function resetPersistent(
  store: VariableStore,
  pipeline: Pipeline,
  name: string,
): Promise<void> {
  const declaration = declarationOf(pipeline, name);

  await serial(pipeline.id, async () => {
    const { values } = await store.load(pipeline);

    values[name] = initialValue(declaration);
    await store.save(pipeline, values);
  });
}
