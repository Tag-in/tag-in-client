import { basename, join } from 'node:path';
import { parseArguments, substitute, usesVariable } from '../../../shared/command/index.ts';
import { fileValues, render } from '../template/index.ts';
import { cleanName } from './clean-name.ts';
import type { CommandOptions, CommandPlan } from './types.ts';

const TEMPORARY_FOLDER = '<임시 폴더>';

export async function planCommand(
  source: string,
  options: CommandOptions,
  statPath = source,
  temporaryFolder = TEMPORARY_FOLDER,
): Promise<CommandPlan> {
  const parsed = parseArguments(options.arguments);
  const values = await fileValues(source, statPath);
  const { folder = '', name = '', extension = '' } = options;
  let target: string | undefined;

  if (usesVariable(parsed, 'output')) {
    const stem = render(name, { ...values, counter: '' }, '출력 이름');

    target = join(folder, cleanName(stem, `.${extension}`));
  }

  const output = target === undefined ? '' : join(temporaryFolder, basename(target));
  const filled = substitute(
    parsed,
    { ...values, input: source, output, outputDir: folder },
    options.extracted,
  );

  return { target, arguments: filled };
}
