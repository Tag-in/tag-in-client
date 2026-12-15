import { functionCheck, recursionCheck } from '../../../shared/pipeline/index.ts';
import type { CallCatalog } from '../functions/index.ts';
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
  catalog: CallCatalog = new Map([[pipeline.id, pipeline]]),
): Promise<GateResult> {
  const context = { programIds: new Set(), pipelines: catalog };
  const blocks = functionCheck.run(pipeline, context);

  if (blocks.length > 0) {
    return { tested: 0, findings: blocks.map((finding) => ({ ...finding, level: 'block' })) };
  }

  const warnings = recursionCheck.run(pipeline, context);
  const sources = await listSources(pipeline, allowedDirs);
  const shown = sources.slice(0, limits.previewLimit);
  const deadline = Date.now() + limits.gateSeconds * 1000;
  let timedOut = false;

  const files = await previewPipeline(
    pipeline,
    shown,
    allowedDirs,
    () => {
      timedOut = Date.now() >= deadline;

      return timedOut;
    },
    catalog,
  );

  const metrics = measure(files);
  const findings = judge({ metrics, timedOut }, limits);

  for (const warning of warnings) {
    findings.push({ ...warning, level: 'warn' });
  }

  const { tested, maxIterationsObserved } = metrics;

  return maxIterationsObserved > 0
    ? { findings, tested, maxIterationsObserved }
    : { findings, tested };
}
