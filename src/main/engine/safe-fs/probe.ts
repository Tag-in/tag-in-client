import { open } from 'node:fs/promises';

export async function probeRead(path: string): Promise<void> {
  const handle = await open(path, 'r');

  await handle.close();
}
