import type { GateResult } from '../../../shared/ipc/index.ts';
import type { RuntimeSettings } from '../../../shared/runtime/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { listSources, previewPipeline } from '../preview/index.ts';
import { judge } from './judge.ts';
import { measure } from './measure.ts';

export async function runGate(
  pipeline: Pipeline,
  allowedDirs: readonly string[],
  limits: RuntimeSettings,
): Promise<GateResult> {
  const sources = await listSources(pipeline, allowedDirs);
  const shown = sources.slice(0, limits.previewLimit);
  const deadline = Date.now() + limits.gateSeconds * 1000;
  let timedOut = false;

  const files = await previewPipeline(pipeline, shown, allowedDirs, () => {
    timedOut = Date.now() >= deadline;

    return timedOut;
  });

  const metrics = measure(files);
  const findings = judge({ metrics, timedOut }, limits);

  const { tested, maxIterationsObserved } = metrics;

  return maxIterationsObserved > 0
    ? { findings, tested, maxIterationsObserved }
    : { findings, tested };
}
