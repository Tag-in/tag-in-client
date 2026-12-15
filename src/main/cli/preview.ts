import { relatedPipeline } from './related-pipeline.ts';
import { loadCalls } from '../engine/functions/index.ts';
import { conditionPort } from '../engine/condition/index.ts';
import { readPipeline } from '../engine/pipeline/index.ts';
import { listSources, previewPipeline, type FilePreview } from '../engine/preview/index.ts';
import type { PreviewOptions } from './types.ts';

const CONDITION_LABELS: Record<string, string> = {
  true: '조건: 참',
  false: '조건: 거짓',
  else: '갈래: 그 외',
  duplicate: '중복 확인: 중복',
  new: '중복 확인: 새 파일',
  found: '값 추출: 찾음',
  missing: '값 추출: 못 찾음',
};

function conditionLabel(operation: string, port: string): string {
  const name = operation.slice(operation.indexOf(':') + 1);

  return CONDITION_LABELS[port] ?? `갈래: ${name}`;
}

function print({ source, steps, error }: FilePreview): void {
  console.log(source);

  for (const { operation, to, arguments: filled } of steps) {
    const port = conditionPort(operation);

    if (operation === 'trash') {
      console.log(`  휴지통으로: ${to}`);
    } else if (port === undefined) {
      console.log(`  ${operation} → ${to}`);
    } else {
      console.log(`  ${conditionLabel(operation, port)}`);
    }

    for (const argument of filled ?? []) {
      console.log(`    인자: ${JSON.stringify(argument)}`);
    }
  }

  if (error !== undefined) {
    console.log(`  실패 예상: ${error}`);
  }
}

export async function previewCli(options: PreviewOptions): Promise<void> {
  const { pipelinePath, allowedDirs, sourcePaths } = options;
  const pipeline = await readPipeline(pipelinePath);
  const sources = sourcePaths.length > 0 ? sourcePaths : await listSources(pipeline, allowedDirs);

  if (sources.length === 0) {
    console.log('미리볼 파일이 없습니다.');

    return;
  }

  const catalog = await loadCalls(pipeline, relatedPipeline(pipelinePath));
  const previews = await previewPipeline(pipeline, sources, allowedDirs, undefined, catalog);

  previews.forEach(print);

  if (previews.some((preview) => preview.error !== undefined)) {
    process.exitCode = 1;
  }
}
