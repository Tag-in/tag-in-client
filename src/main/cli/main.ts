import { parseCliArgs } from './args.ts';
import { runCli } from './run.ts';

try {
  const options = parseCliArgs(process.argv.slice(2));

  await runCli(options);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
