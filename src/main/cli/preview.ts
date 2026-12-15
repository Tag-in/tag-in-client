import { conditionPort } from '../engine/condition/index.ts';
import { readPipeline } from '../engine/pipeline/index.ts';
import { listSources, previewPipeline, type FilePreview } from '../engine/preview/index.ts';
import type { PreviewOptions } from './types.ts';

const PORT_LABELS = { true: '참', false: '거짓' };

function print({ source, steps, error }: FilePreview): void {
  console.log(source);

  for (const { operation, to, arguments: filled } of steps) {
    const port = conditionPort(operation);

    if (operation === 'trash') {
      console.log(`  휴지통으로: ${to}`);
    } else if (port === undefined) {
      console.log(`  ${operation} → ${to}`);
    } else {
      console.log(`  조건: ${PORT_LABELS[port]}`);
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

  const previews = await previewPipeline(pipeline, sources, allowedDirs);

  previews.forEach(print);

  if (previews.some((preview) => preview.error !== undefined)) {
    process.exitCode = 1;
  }
}
