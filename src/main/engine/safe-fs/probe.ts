import { open, readFile, stat } from 'node:fs/promises';

export function openRead(path: string) {
  return open(path, 'r');
}

export async function probeRead(path: string): Promise<void> {
  const handle = await openRead(path);

  await handle.close();
}

export async function readHead(path: string, length: number): Promise<Buffer> {
  const handle = await openRead(path);

  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);

    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function readWhole(path: string, limit: number): Promise<Buffer> {
  const { size } = await stat(path);

  if (size > limit) {
    throw new Error(`파일이 너무 큽니다 (${limit / 1024 / 1024}MB까지): ${path}`);
  }

  return readFile(path);
}
