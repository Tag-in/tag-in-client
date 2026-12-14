import { delimiter } from 'node:path';

export function withSearchPaths(
  environment: NodeJS.ProcessEnv,
  folders: readonly string[],
): NodeJS.ProcessEnv {
  const existing = Object.keys(environment).find((key) => key.toUpperCase() === 'PATH');
  const key = existing ?? 'PATH';
  const current = environment[key];
  const paths = current === undefined ? [...folders] : [current, ...folders];

  return { ...environment, [key]: paths.join(delimiter) };
}
