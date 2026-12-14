import { mkdir, open, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { retry } from './retry.ts';

export async function writeAtomic(path: string, text: string): Promise<void> {
  const temporary = `${path}.tmp`;

  await mkdir(dirname(path), { recursive: true });

  const handle = await retry(() => open(temporary, 'w'));

  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }

  await retry(() => rename(temporary, path));
}
