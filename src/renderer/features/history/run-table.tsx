import { Fragment } from 'react';
import type { RunItem } from '../../../shared/ipc/index.ts';
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { groupByDay } from './day.ts';
import { PIPELINE_COLUMN, RunRow, type RowActions } from './run-row.tsx';
import { canUndo } from './status.ts';

interface Props extends RowActions {
  runs: RunItem[];
  names: ReadonlyMap<string, string>;
  selected: ReadonlySet<number>;
  onSelectAll: (selected: boolean) => void;
}

export function RunTable({ runs, names, selected, onSelectAll, ...actions }: Props) {
  const undoable = runs.filter(canUndo);
  const isAllSelected = undoable.length > 0 && undoable.every(({ id }) => selected.has(id));
  const groups = groupByDay(runs, new Date());

  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow className="text-xs text-muted-foreground hover:bg-transparent">
          <TableHead className="w-10">
            <input
              aria-label="모두 선택"
              checked={isAllSelected}
              className="size-4 align-middle accent-primary"
              disabled={undoable.length === 0}
              onChange={(event) => onSelectAll(event.target.checked)}
              type="checkbox"
            />
          </TableHead>
          <TableHead className="text-muted-foreground">파일</TableHead>
          <TableHead className={cn('text-muted-foreground', PIPELINE_COLUMN)}>파이프라인</TableHead>
          <TableHead className="w-28 text-muted-foreground">상태</TableHead>
          <TableHead className="w-16 text-muted-foreground">시각</TableHead>
          <TableHead className="w-40 @max-2xl:w-24">
            <span className="sr-only">동작</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <tbody>
        {groups.map(([day, items]) => (
          <Fragment key={day}>
            <tr className="border-b bg-muted/60">
              <th className="px-4 py-1.5 text-left text-xs font-semibold" colSpan={6}>
                {day}
                <span className="ml-2 font-normal text-muted-foreground">{items.length}건</span>
              </th>
            </tr>
            {items.map((item) => (
              <RunRow
                {...actions}
                key={item.id}
                item={item}
                name={names.get(item.pipelineId) ?? '삭제된 파이프라인'}
                isDeleted={!names.has(item.pipelineId)}
                isSelected={selected.has(item.id)}
              />
            ))}
          </Fragment>
        ))}
      </tbody>
    </Table>
  );
}
