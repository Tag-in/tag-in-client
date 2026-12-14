import { spawn, type ChildProcess } from 'node:child_process';
import { createCapture } from './capture.ts';
import type { ProcessRequest, ProcessResult } from './types.ts';

const DRAIN_MS = 1000;

function killTree({ pid }: ChildProcess): void {
  if (pid === undefined) {
    return;
  }

  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true });

    killer.on('error', (error) => console.error(error));

    return;
  }

  try {
    process.kill(-pid, 'SIGKILL');
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;

    if (code !== 'ESRCH') {
      console.error(error);
    }
  }
}

export function runProcess(request: ProcessRequest): Promise<ProcessResult> {
  const { program, args, cwd, env, timeoutMs, signal } = request;
  const stdout = createCapture();
  const stderr = createCapture();

  if (signal?.aborted) {
    return Promise.resolve({
      exitCode: null,
      exitSignal: null,
      interruption: 'aborted',
      stdout: '',
      stderr: '',
    });
  }

  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      cwd,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32',
    });

    let interruption: ProcessResult['interruption'];
    let drain: NodeJS.Timeout | undefined;

    function interrupt(reason: 'timeout' | 'aborted'): void {
      interruption = reason;
      killTree(child);
    }

    function abort(): void {
      interrupt('aborted');
    }

    function settle(): void {
      clearTimeout(timer);
      clearTimeout(drain);
      signal?.removeEventListener('abort', abort);
    }

    const timer = setTimeout(() => interrupt('timeout'), timeoutMs);

    signal?.addEventListener('abort', abort);

    child.stdout.on('data', (chunk: Buffer) => stdout.add(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.add(chunk));

    child.on('exit', () => {
      drain = setTimeout(() => {
        killTree(child);
        child.stdout.destroy();
        child.stderr.destroy();
      }, DRAIN_MS);
    });

    child.on('error', (error) => {
      settle();
      reject(error);
    });

    child.on('close', (exitCode, exitSignal) => {
      settle();

      resolve({
        exitCode,
        exitSignal,
        interruption,
        stdout: stdout.text(),
        stderr: stderr.text(),
      });
    });
  });
}
