import { ChevronDown, ChevronRight } from 'lucide-react';
import type { RunItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { CancelButton } from './cancel-button.tsx';
import { RunResult } from './run-result.tsx';
import { RunSteps } from './run-steps.tsx';
import { StatusBadge } from './status-badge.tsx';
import { canRetry, canUndo, operationLabel, STATUSES } from './status.ts';

interface Props {
  item: RunItem;
  name: string;
  isDeleted: boolean;
  isBusy: boolean;
  isOpen: boolean;
  isSelected: boolean;
  version: number;
  onToggle: () => void;
  onSelect: (selected: boolean) => void;
  onRetry: () => void;
  onUndo: () => void;
  run: (command: () => Promise<void>) => void;
}

export function RunRow(props: Props) {
  const { item, name, isDeleted, isBusy, isOpen, isSelected, version, run } = props;
  const { id, sourcePath, currentPath, status, startedAt, isPartlyUndone, runningStep } = item;
  const Chevron = isOpen ? ChevronDown : ChevronRight;

  return (
    <>
      <TableRow className="hover:bg-muted/50">
        <TableCell>
          <input
            aria-label={`실행 ${id} 선택`}
            checked={isSelected}
            className="size-4 accent-primary"
            disabled={!canUndo(item)}
            onChange={(event) => props.onSelect(event.target.checked)}
            type="checkbox"
          />
        </TableCell>
        <TableCell className="text-xs text-muted-foreground">
          {new Date(startedAt).toLocaleString('ko-KR')}
        </TableCell>
        <TableCell className="truncate" title={name}>
          {name}
        </TableCell>
        <TableCell>
          <button
            aria-expanded={isOpen}
            aria-label={`실행 ${id} 상세`}
            className="flex w-full min-w-0 items-center gap-1 overflow-hidden rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={props.onToggle}
            type="button"
          >
            <Chevron aria-hidden className="size-4 shrink-0" />
            <PathText path={sourcePath} />
          </button>
        </TableCell>
        <TableCell>
          <StatusBadge status={STATUSES[status]} />
          {runningStep !== undefined && (
            <p className="text-xs text-muted-foreground">{operationLabel(runningStep)}</p>
          )}
          {isPartlyUndone && <p className="text-xs text-warning">일부 되돌림</p>}
        </TableCell>
        <TableCell className="text-right">
          {status === 'running' && (
            <CancelButton
              label={`실행 ${id} 취소`}
              onCancel={() => run(() => window.tagIn.cancelRun(id))}
            />
          )}
          {canRetry(item) && (
            <Button
              aria-label={`실행 ${id} 재시도`}
              disabled={isBusy || isDeleted}
              onClick={props.onRetry}
              title={isDeleted ? '삭제된 파이프라인은 재시도할 수 없습니다' : undefined}
              variant="ghost"
            >
              재시도
            </Button>
          )}
          {canUndo(item) && (
            <Button
              aria-label={`실행 ${id} 되돌리기`}
              disabled={isBusy}
              onClick={props.onUndo}
              variant="ghost"
            >
              되돌리기
            </Button>
          )}
        </TableCell>
      </TableRow>

      {isOpen && (
        <TableRow className="bg-muted/30">
          <TableCell colSpan={6} className="py-3">
            <RunResult runId={id} path={currentPath} run={run} />
            <RunSteps runId={id} version={version} run={run} />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
