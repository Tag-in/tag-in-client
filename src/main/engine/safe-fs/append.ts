import { lstat, open } from 'node:fs/promises';
import { assertAllowed } from '../path-check/index.ts';
import { codeOf, retry } from './retry.ts';

const MARK = '\ufeff';
const NEWLINE = '\r\n';

async function statusOf(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') {
      return undefined;
    }

    throw error;
  }
}

async function readAt(path: string, position: number, length: number): Promise<string> {
  const handle = await retry(() => open(path, 'r'));

  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, position);

    return buffer.toString('utf8', 0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function write(path: string, flag: string, text: string): Promise<void> {
  const handle = await retry(() => open(path, flag));

  try {
    await handle.writeFile(text, 'utf8');
  } finally {
    await handle.close();
  }
}

export async function appendRow(
  path: string,
  header: string,
  row: string,
  allowedDirs: readonly string[],
): Promise<void> {
  await assertAllowed(path, allowedDirs);

  const status = await statusOf(path);

  if (status === undefined) {
    await write(path, 'wx', `${MARK}${header}${NEWLINE}${row}${NEWLINE}`);

    return;
  }

  if (!status.isFile()) {
    throw new Error(`일반 파일이 아닙니다: ${path}`);
  }

  const head = await readAt(path, 0, Buffer.byteLength(MARK + header + NEWLINE));
  const [firstLine] = head.replace(MARK, '').split(/\r?\n/);

  if (firstLine !== header) {
    throw new Error(`기존 파일의 열이 달라 기록하지 않았습니다: ${path}`);
  }

  const last = await readAt(path, status.size - 1, 1);
  const separator = last === '\n' ? '' : NEWLINE;

  await write(path, 'a', `${separator}${row}${NEWLINE}`);
}
