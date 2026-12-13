import { parseCliArgs } from './args.ts';
import { previewCli } from './preview.ts';
import { runCli } from './run.ts';

try {
  const options = parseCliArgs(process.argv.slice(2));

  if (options.command === 'preview') {
    await previewCli(options);
  } else {
    await runCli(options);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
