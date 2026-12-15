import {
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleX,
  LoaderCircle,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { RunItem } from '../../../shared/ipc/index.ts';
import { NODE_TYPES } from '../../../shared/pipeline/index.ts';

export interface Status {
  label: string;
  Icon: LucideIcon;
  color: string;
}

export const STATUSES: Record<RunItem['status'] | 'waiting' | 'unchanged', Status> = {
  waiting: { label: '대기', Icon: CircleDashed, color: 'text-muted-foreground' },
  running: { label: '실행 중', Icon: LoaderCircle, color: 'text-info' },
  succeeded: { label: '성공', Icon: CircleCheck, color: 'text-success' },
  unchanged: { label: '변경 없음', Icon: CircleMinus, color: 'text-muted-foreground' },
  failed: { label: '실패', Icon: CircleX, color: 'text-destructive' },
  undone: { label: '되돌림', Icon: Undo2, color: 'text-muted-foreground' },
};

const CONDITION_RESULTS: Record<string, string> = {
  'condition-true': '조건: 참',
  'condition-false': '조건: 거짓',
  'condition-else': '갈래: 그 외',
  'condition-duplicate': '중복 확인: 중복',
  'condition-new': '중복 확인: 새 파일',
  'condition-found': '값 추출: 찾음',
  'condition-missing': '값 추출: 못 찾음',
};

const CASE_OPERATION = /^condition-case-[0-9]+:(.*)$/s;

export function operationLabel(operation: string): string {
  const caseName = CASE_OPERATION.exec(operation)?.[1];

  if (caseName !== undefined) {
    return `갈래: ${caseName}`;
  }

  return CONDITION_RESULTS[operation] ?? NODE_TYPES[operation]?.label ?? operation;
}

export function statusOf({ status, isUnchanged }: RunItem): Status {
  return STATUSES[isUnchanged ? 'unchanged' : status];
}

export function canUndo({ status, isUnchanged }: RunItem): boolean {
  return !isUnchanged && status !== 'undone' && status !== 'running';
}

export function canRetry({ status, isPartlyUndone }: RunItem): boolean {
  return status === 'failed' && !isPartlyUndone;
}
