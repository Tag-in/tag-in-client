import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, constants, realpath, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import type { InspectedProgram } from './types.ts';

const INTERPRETER =
  /^(ba|da|z|k|c|tc|fi)?sh$|^(cmd|powershell|pwsh|env|node|deno|bun|osascript|wscript|cscript|mshta)$|^(python|ruby|perl|php)[\d.]*w?$/;

function nameOf(path: string): string {
  const extension = extname(path);
  const isExe = extension.toLowerCase() === '.exe';

  return basename(path, isExe ? extension : '');
}

export async function isInterpreter(path: string): Promise<boolean> {
  const target = await realpath(path).catch(() => path);

  return [path, target].some((candidate) => INTERPRETER.test(nameOf(candidate).toLowerCase()));
}

async function assertRunnable(path: string, platform: NodeJS.Platform): Promise<void> {
  if (platform === 'darwin' && extname(path).toLowerCase() === '.app') {
    throw new Error('.app은 등록할 수 없습니다. 안의 Contents/MacOS 실행 파일을 골라 주세요');
  }

  const status = await stat(path);

  if (!status.isFile()) {
    throw new Error(`실행 파일이 아닙니다: ${path}`);
  }

  if (platform === 'win32') {
    if (extname(path).toLowerCase() !== '.exe') {
      throw new Error('Windows에서는 .exe 파일만 등록할 수 있습니다');
    }

    return;
  }

  await access(path, constants.X_OK).catch(() => {
    throw new Error(`실행 권한이 없는 파일입니다: ${path}`);
  });
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');

  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
  }

  return hash.digest('hex');
}

export async function inspectProgram(
  path: string,
  platform: NodeJS.Platform = process.platform,
): Promise<InspectedProgram> {
  await assertRunnable(path, platform);

  const sha256 = await hashFile(path);

  return { name: nameOf(path), path, sha256 };
}
