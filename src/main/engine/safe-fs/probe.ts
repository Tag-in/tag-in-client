import { open } from 'node:fs/promises';

export async function probeRead(path: string): Promise<void> {
  const handle = await open(path, 'r');

  await handle.close();
}

export async function readHead(path: string, length: number): Promise<Buffer> {
  const handle = await open(path, 'r');

  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);

    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}
