import { useRef, type MouseEvent } from 'react';
import type { RunItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { CancelButton } from './cancel-button.tsx';
import { ElapsedTime } from './elapsed-time.tsx';
import { splitPath } from './file-path.ts';
import { StatusBadge } from './status-badge.tsx';
import { canRetry, canUndo, operationLabel, statusOf } from './status.ts';

export const PIPELINE_COLUMN =
  'w-32 truncate @max-2xl:w-0 @max-2xl:overflow-hidden @max-2xl:p-0 @max-2xl:text-[0px]';

export interface RowActions {
  isBusy: boolean;
  onOpen: (runId: number, opener: HTMLElement) => void;
  onSelect: (runId: number, selected: boolean) => void;
  onRetry: (runId: number) => void;
  onUndo: (runId: number) => void;
  run: (command: () => Promise<void>) => void;
}

interface Props extends RowActions {
  item: RunItem;
  name: string;
  isDeleted: boolean;
  isSelected: boolean;
}

export function RunRow(props: Props) {
  const { item, name, isDeleted, isBusy, isSelected, run } = props;
  const { id, sourcePath, status, startedAt, isPartlyUndone, runningStep, failedStep, error } =
    item;
  const file = splitPath(sourcePath);
  const started = new Date(startedAt);
  const time = started.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const opener = useRef<HTMLButtonElement>(null);

  function openFromRow(event: MouseEvent): void {
    const target = event.target as Element;

    if (target.closest('button, input') !== null || opener.current === null) {
      return;
    }

    props.onOpen(id, opener.current);
  }

  return (
    <TableRow
      className={cn(
        'cursor-pointer align-top motion-safe:animate-in motion-safe:fade-in-0',
        isSelected && 'bg-muted/50',
      )}
      onClick={openFromRow}
    >
      <TableCell className="align-top">
        {canUndo(item) && (
          <input
            aria-label={`실행 ${id} 선택`}
            checked={isSelected}
            className="mt-0.5 size-4 accent-primary"
            onChange={(event) => props.onSelect(id, event.target.checked)}
            type="checkbox"
          />
        )}
      </TableCell>
      <TableCell className="align-top">
        <button
          aria-haspopup="dialog"
          aria-label={`실행 ${id} 상세`}
          className="block max-w-full truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => props.onOpen(id, event.currentTarget)}
          ref={opener}
          title={sourcePath}
          type="button"
        >
          {file.name}
        </button>
        <span className="flex min-w-0 text-muted-foreground">
          <PathText path={file.folder} />
        </span>
        <p className="hidden truncate text-xs text-muted-foreground @max-2xl:block">{name}</p>
        {error !== undefined && (
          <p className="mt-1 truncate text-xs text-destructive" title={error}>
            {failedStep !== undefined && (
              <span className="mr-1 font-semibold">{operationLabel(failedStep)} 실패</span>
            )}
            {error}
          </p>
        )}
      </TableCell>
      <TableCell className={cn('align-top', PIPELINE_COLUMN)} title={name}>
        {name}
      </TableCell>
      <TableCell className="align-top">
        <StatusBadge status={statusOf(item)} />
        {runningStep !== undefined && (
          <p className="truncate text-xs text-muted-foreground">{operationLabel(runningStep)}</p>
        )}
        {isPartlyUndone && <p className="text-xs text-warning">일부 되돌림</p>}
      </TableCell>
      <TableCell
        className="align-top text-muted-foreground tabular-nums"
        title={started.toLocaleString('ko-KR')}
      >
        {time}
        {status === 'running' && (
          <div>
            <ElapsedTime startedAt={started.getTime()} />
          </div>
        )}
      </TableCell>
      <TableCell className="py-1 pr-3 text-right align-top">
        <div className="flex justify-end @max-2xl:flex-col @max-2xl:items-end">
          {status === 'running' && (
            <CancelButton
              label={`실행 ${id} 정지`}
              running
              onCancel={() => run(() => window.tagIn.cancelRun(id))}
            />
          )}
          {canRetry(item) && (
            <Button
              aria-label={`실행 ${id} 재시도`}
              disabled={isBusy || isDeleted}
              onClick={() => props.onRetry(id)}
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
              onClick={() => props.onUndo(id)}
              variant="ghost"
            >
              되돌리기
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
