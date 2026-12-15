import { join } from 'node:path';
import { appendRow } from '../engine/safe-fs/index.ts';

const HEADER = 'time,event,detail';

function quote(text: string): string {
  return `"${text.replaceAll('"', '""')}"`;
}

export async function writeAppLog(dataDir: string, event: string, detail: string): Promise<void> {
  const row = [new Date().toISOString(), event, quote(detail)].join(',');

  await appendRow(join(dataDir, 'app-log.csv'), HEADER, row, [dataDir]);
}
