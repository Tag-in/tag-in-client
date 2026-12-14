import type { QueuedJob } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { Table, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusBadge } from './status-badge.tsx';
import { STATUSES } from './status.ts';

interface Props {
  queue: QueuedJob[];
  nameOf: (pipelineId: string) => string;
  run: (command: () => Promise<void>) => void;
}

export function QueueList({ queue, nameOf, run }: Props) {
  if (queue.length === 0) {
    return (
      <p className="border-b border-border px-4 py-3 text-muted-foreground">
        대기 중인 파일이 없습니다.
      </p>
    );
  }

  return (
    <div className="max-h-48 shrink-0 overflow-auto">
      <Table className="min-w-lg table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-1/4">파이프라인</TableHead>
            <TableHead>파일</TableHead>
            <TableHead className="w-28">상태</TableHead>
            <TableHead className="w-20">
              <span className="sr-only">동작</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <tbody>
          {queue.map(({ id, pipelineId, path, status }) => (
            <TableRow key={id}>
              <TableCell className="truncate">{nameOf(pipelineId)}</TableCell>
              <TableCell>
                <PathText path={path} />
              </TableCell>
              <TableCell>
                <StatusBadge status={STATUSES[status]} />
              </TableCell>
              <TableCell className="text-right">
                {status === 'waiting' && (
                  <Button
                    aria-label={`${path} 대기 취소`}
                    onClick={() => run(() => window.tagIn.cancelQueued(id))}
                    variant="ghost"
                  >
                    취소
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
