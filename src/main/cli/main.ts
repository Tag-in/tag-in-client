import { applyRuntimeFile } from '../engine/library/index.ts';
import { parseCliArgs } from './args.ts';
import { historyCli } from './history.ts';
import { previewCli } from './preview.ts';
import { retryCli } from './retry.ts';
import { runCli } from './run.ts';
import { undoCli } from './undo.ts';

try {
  const options = parseCliArgs(process.argv.slice(2));

  if (options.command !== 'history' && options.preferencesPath !== undefined) {
    await applyRuntimeFile(options.preferencesPath);
  }

  if (options.command === 'preview') {
    await previewCli(options);
  } else if (options.command === 'history') {
    historyCli(options);
  } else if (options.command === 'undo') {
    await undoCli(options);
  } else if (options.command === 'retry') {
    await retryCli(options);
  } else {
    await runCli(options);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
