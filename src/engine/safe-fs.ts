// 파일을 바꾸는 코드는 이 모듈에만 둔다. 어떤 작업도 기존 파일을 덮어쓰지 않는다.
import { copyFile as copyContents, lstat, open, rename, unlink, utimes } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { assertAllowed, pathKey } from './path-check.ts';

// Windows에서 백신이나 다른 프로그램이 파일을 잡고 있을 때 나는 오류.
const LOCK_CODES = ['EBUSY', 'EPERM', 'EACCES'];
const RETRY_DELAYS_MS = [100, 200, 400, 800, 1600];

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

async function retry<T>(operation: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await operation();
    } catch (error) {
      if (!LOCK_CODES.includes(codeOf(error))) throw error;
      await sleep(delay);
    }
  }
  return operation();
}

/** 대소문자·NFC/NFD만 다른 이름으로 같은 파일을 가리키는지. */
async function isSameFile(a: string, b: string): Promise<boolean> {
  if ((await pathKey(a)) !== (await pathKey(b))) return false;
  const [x, y] = await Promise.all([lstat(a, { bigint: true }), lstat(b, { bigint: true })]);
  return x.dev === y.dev && x.ino === y.ino;
}

/**
 * 비어 있는 이름을 빈 파일로 선점한다. 겹치면 `이름 (1).ext`처럼 번호를 올린다.
 * `movingFrom` 자신을 가리키는 이름을 만나면 선점 없이 `isSource`로 돌려준다.
 */
async function reserve(target: string, movingFrom?: string): Promise<{ path: string; isSource: boolean }> {
  const { dir, name, ext } = parse(target);
  for (let n = 0; ; n++) {
    const path = n === 0 ? target : join(dir, `${name} (${n})${ext}`);
    try {
      await (await retry(() => open(path, 'wx'))).close();
      return { path, isSource: false };
    } catch (error) {
      if (!['EEXIST', 'EISDIR'].includes(codeOf(error))) throw error;
      if (movingFrom !== undefined && (await isSameFile(movingFrom, path))) return { path, isSource: true };
    }
  }
}

// 정리에 실패해도 원래 오류를 알려야 하므로 여기서 난 오류는 버린다.
const discard = (path: string) => retry(() => unlink(path)).catch(() => {});

/** 선점해 둔 빈 파일에 내용과 수정 시각을 복사한다. 실패하면 선점한 파일을 지운다. */
async function copyInto(source: string, reserved: string): Promise<void> {
  try {
    // shortcut: fsync 없이 끝낸다. 이동식 드라이브에서 전원이 끊기는 경우까지 막아야 하면 추가한다.
    await retry(() => copyContents(source, reserved));
    const { atime, mtime } = await lstat(source);
    await utimes(reserved, atime, mtime);
  } catch (error) {
    await discard(reserved);
    throw error;
  }
}

async function check(source: string, target: string, allowedDirs: readonly string[]): Promise<void> {
  await assertAllowed(source, allowedDirs);
  await assertAllowed(target, allowedDirs);
  if (!(await lstat(source)).isFile()) throw new Error(`일반 파일이 아닙니다: ${source}`);
}

/** `source`를 `target`으로 옮기고 실제로 놓인 경로를 돌려준다. */
export async function moveFile(source: string, target: string, allowedDirs: readonly string[]): Promise<string> {
  await check(source, target, allowedDirs);
  const { path, isSource } = await reserve(target, source);
  // 자기 자신의 이름 표기만 바꾼다. 선점한 파일이 없으므로 실패해도 지울 것이 없다.
  if (isSource) {
    await retry(() => rename(source, path));
    return path;
  }
  try {
    await retry(() => rename(source, path));
    return path;
  } catch (error) {
    if (codeOf(error) !== 'EXDEV') {
      await discard(path);
      throw error;
    }
  }
  // 다른 볼륨: 복사한 뒤 원본을 지운다.
  await copyInto(source, path);
  try {
    await retry(() => unlink(source));
  } catch (error) {
    // 원본이 이미 없으면 복사본이 유일한 파일이므로 남긴다.
    if (await lstat(source).then(() => true, () => false)) await discard(path);
    throw error;
  }
  return path;
}

/** `source`를 `target`으로 복사하고 실제로 만들어진 경로를 돌려준다. */
export async function copyFile(source: string, target: string, allowedDirs: readonly string[]): Promise<string> {
  await check(source, target, allowedDirs);
  const { path } = await reserve(target);
  await copyInto(source, path);
  return path;
}
