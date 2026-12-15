import type { NodeType } from '../types.ts';

export const WAIT_SECONDS_LIMIT = 3600;

export const RETRY_LIMIT = 10;

export const RETRY_DELAY_LIMIT = 3600;

export interface RetryOptions {
  attempts: number;
  delaySeconds: number;
}

export function isWaitSeconds(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= WAIT_SECONDS_LIMIT
  );
}

export function isRetryOptions(value: unknown): value is RetryOptions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const { attempts, delaySeconds, ...unknown } = value as Record<string, unknown>;

  return (
    Object.keys(unknown).length === 0 &&
    typeof attempts === 'number' &&
    Number.isInteger(attempts) &&
    attempts >= 0 &&
    attempts <= RETRY_LIMIT &&
    typeof delaySeconds === 'number' &&
    Number.isFinite(delaySeconds) &&
    delaySeconds >= 0 &&
    delaySeconds <= RETRY_DELAY_LIMIT
  );
}

export const CONTROL_TYPES: Record<string, NodeType> = {
  call: {
    label: '함수 호출',
    outputs: ['out'],
    options: {
      pipeline: { label: '함수 파이프라인', input: 'pipeline' },
      arguments: { label: '인자', input: 'callArguments' },
      into: { label: '반환값을 저장할 변수', input: 'variable', optional: true },
    },
  },
  return: {
    label: '함수 반환',
    outputs: [],
    options: { value: { label: '반환값', input: 'expression' } },
  },
  stop: {
    label: '실행 끝내기',
    outputs: [],
    options: {
      status: {
        label: '실행 결과',
        input: 'choice',
        choices: { success: '성공', failure: '실패' },
      },
      message: { label: '메시지', input: 'outputName', optional: true },
    },
  },
  wait: {
    label: '대기',
    outputs: ['out'],
    options: { seconds: { label: '대기 시간(초)', input: 'expression' } },
  },
};
