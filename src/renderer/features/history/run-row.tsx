import type { RunItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { TableCell, TableRow } from '@/components/ui/table';
import { CancelButton } from './cancel-button.tsx';
import { StatusBadge } from './status-badge.tsx';
import { canRetry, canUndo, operationLabel, STATUSES } from './status.ts';

interface Props {
  item: RunItem;
  name: string;
  isDeleted: boolean;
  isBusy: boolean;
  isSelected: boolean;
  onOpen: (opener: HTMLElement) => void;
  onSelect: (selected: boolean) => void;
  onRetry: () => void;
  onUndo: () => void;
  run: (command: () => Promise<void>) => void;
}

export function RunRow(props: Props) {
  const { item, name, isDeleted, isBusy, isSelected, run } = props;
  const { id, sourcePath, status, startedAt, isPartlyUndone, runningStep } = item;

  return (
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
          aria-haspopup="dialog"
          aria-label={`실행 ${id} 상세`}
          className="flex w-full min-w-0 overflow-hidden rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => props.onOpen(event.currentTarget)}
          type="button"
        >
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
  );
}
