import { lstat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { TIMEOUT_MINUTES } from '../../../shared/pipeline/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { runProcess, withSearchPaths, type ProcessResult } from '../process/index.ts';
import {
  assertDirectory,
  numberedPath,
  placeFile,
  withTemporaryFolder,
  type OnPlace,
} from '../safe-fs/index.ts';
import { planCommand } from './command.ts';
import type { CommandHost, CommandOptions, CommandOutput } from './types.ts';

export const CANCELLED = '사용자가 취소했습니다';

export class CommandExecutionError extends Error {}

const MINUTE_MS = 60 * 1000;

export const refuseCommand: CommandHost = {
  async authorize() {
    throw new Error('이곳에서는 명령 노드를 실행할 수 없습니다');
  },
};

function failureOf(
  result: ProcessResult,
  minutes: number,
  abortReason: unknown,
): string | undefined {
  const { exitCode, exitSignal, interruption } = result;

  if (interruption === 'timeout') {
    return `시간 제한 ${minutes}분을 넘어 종료했습니다`;
  }

  if (interruption === 'aborted' && abortReason === CANCELLED) {
    return CANCELLED;
  }

  if (interruption === 'aborted') {
    return '앱을 종료해 명령을 중단했습니다';
  }

  if (exitSignal !== null) {
    return `명령이 ${exitSignal} 신호로 끝났습니다. macOS가 실행을 막았다면 시스템 설정의 '개인정보 보호 및 보안'에서 허용해 주세요`;
  }

  if (exitCode !== 0) {
    return `명령이 종료 코드 ${exitCode}로 끝났습니다`;
  }

  return undefined;
}

async function assertCreated(output: string): Promise<void> {
  const status = await lstat(output).catch(() => undefined);

  if (!status?.isFile()) {
    throw new CommandExecutionError('명령은 끝났지만 ${output} 파일이 만들어지지 않았습니다');
  }
}

export async function executeCommand(
  source: string,
  options: CommandOptions,
  allowedDirs: readonly string[],
  host: CommandHost,
  onPlace: OnPlace,
  onOutput: (output: CommandOutput) => void,
): Promise<string | undefined> {
  const { folder, timeout = TIMEOUT_MINUTES.fallback } = options;

  await assertAllowed(source, allowedDirs);

  if (folder !== undefined) {
    await assertAllowed(folder, allowedDirs);
    await assertDirectory(folder);
  }

  return withTemporaryFolder(async (temporary) => {
    const plan = await planCommand(source, options, source, temporary);
    const program = await host.authorize(options);
    const result = await runProcess({
      program: program.path,
      args: plan.arguments,
      cwd: folder ?? temporary,
      env: withSearchPaths(process.env, program.searchFolders),
      timeoutMs: timeout * MINUTE_MS,
      signal: host.signal,
    });

    const { stdout, stderr } = result;

    onOutput({ stdout, stderr });

    const failure = failureOf(result, timeout, host.signal?.reason);

    if (failure !== undefined) {
      if (result.interruption === 'aborted') {
        throw new Error(failure);
      }

      throw new CommandExecutionError(failure);
    }

    const { target } = plan;

    if (target === undefined) {
      return undefined;
    }

    const output = join(temporary, basename(target));

    await assertCreated(output);

    return placeFile(
      output,
      (number) => numberedPath(target, number),
      allowedDirs,
      (path) => onPlace(path, output),
    );
  });
}
