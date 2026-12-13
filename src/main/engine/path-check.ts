import { lstat, realpath } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';

// native는 디스크에 저장된 실제 대소문자를 돌려준다.
const realpathNative = promisify(realpath.native);
const lstatAsync = promisify(lstat);

/** 링크를 모두 푼 실제 위치. 아직 없는 부분은 존재하는 가장 가까운 상위 폴더 아래에 붙인다. */
async function realLocation(path: string): Promise<string> {
  try {
    return await realpathNative(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    // 이름은 있는데 해석이 안 되면 끊어진 링크다. 어디를 가리키는지 확인할 수 없어 거부한다.
    const missing = await lstatAsync(path).then(
      () => false,
      (e: NodeJS.ErrnoException) => e.code === 'ENOENT',
    );
    const parent = dirname(path);
    if (!missing || parent === path) throw error;
    return join(await realLocation(parent), basename(path));
  }
}

/** `path`가 허용 폴더(자신 포함) 안이 아니면 던진다. 파일을 바꾸기 직전에 부른다. */
export async function assertAllowed(path: string, allowedDirs: readonly string[]): Promise<void> {
  // `링크/..`는 OS와 문자열 계산의 결과가 다르므로 `..`가 든 경로는 받지 않는다.
  if (!isAbsolute(path) || path.split(/[\\/]/).includes('..')) {
    throw new Error(`절대 경로가 아니거나 '..'가 들어 있습니다: ${path}`);
  }
  const target = await realLocation(path);
  for (const dir of allowedDirs) {
    // 연결이 끊긴 드라이브처럼 확인할 수 없는 허용 폴더는 아무것도 허용하지 않는다.
    const root = await realpathNative(dir).catch(() => undefined);
    if (root === undefined) continue;
    const rel = relative(root, target);
    // Windows에서 드라이브가 다르면 rel이 `..` 없는 절대 경로가 된다.
    if (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) return;
  }
  throw new Error(`허용 폴더 밖의 경로입니다: ${path}`);
}

/** 처리 기록을 찾는 용도의 키. 파일 작업이나 허용 검사에는 쓰지 않는다. */
export async function pathKey(path: string): Promise<string> {
  const parent = await realLocation(dirname(path));
  return join(parent, basename(path)).normalize('NFC').toLowerCase();
}
