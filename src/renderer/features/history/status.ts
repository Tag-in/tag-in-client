import {
  CircleCheck,
  CircleDashed,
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

export const STATUSES: Record<RunItem['status'] | 'waiting', Status> = {
  waiting: { label: '대기', Icon: CircleDashed, color: 'text-muted-foreground' },
  running: { label: '실행 중', Icon: LoaderCircle, color: 'text-info' },
  succeeded: { label: '성공', Icon: CircleCheck, color: 'text-success' },
  failed: { label: '실패', Icon: CircleX, color: 'text-destructive' },
  undone: { label: '되돌림', Icon: Undo2, color: 'text-muted-foreground' },
};

const CONDITION_RESULTS: Record<string, string> = {
  'condition-true': '조건: 참',
  'condition-false': '조건: 거짓',
};

export function operationLabel(operation: string): string {
  return CONDITION_RESULTS[operation] ?? NODE_TYPES[operation]?.label ?? operation;
}

export function canUndo({ status }: RunItem): boolean {
  return status !== 'undone' && status !== 'running';
}

export function canRetry({ status, isPartlyUndone }: RunItem): boolean {
  return status === 'failed' && !isPartlyUndone;
}
