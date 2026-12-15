import type { QueuedJob } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Table, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CancelButton } from './cancel-button.tsx';
import { ElapsedTime } from './elapsed-time.tsx';
import { StatusBadge } from './status-badge.tsx';
import { STATUSES } from './status.ts';

interface Props {
  queue: QueuedJob[];
  nameOf: (pipelineId: string) => string;
  run: (command: () => Promise<void>) => void;
}

interface CancelProps {
  jobIds: number[];
  run: Props['run'];
  className?: string;
}

export function CancelWaiting({ jobIds, run, className }: CancelProps) {
  const count = jobIds.length;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className={className} variant="outline">
          대기 {count}개 취소
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>대기 파일 {count}개를 취소할까요?</DialogTitle>
          <DialogDescription>
            취소한 파일은 자동으로 다시 처리하지 않습니다. 실행 중인 파일은 계속 처리합니다.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter showCloseButton>
          <DialogClose asChild>
            <Button onClick={() => run(() => window.tagIn.cancelWaiting(jobIds))}>
              파일 {count}개 대기 취소
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QueueList({ queue, nameOf, run }: Props) {
  if (queue.length === 0) {
    return (
      <p className="border-b border-border px-4 py-3 text-muted-foreground">
        대기 중인 파일이 없습니다.
      </p>
    );
  }

  const waitingIds = queue.filter(({ status }) => status === 'waiting').map(({ id }) => id);

  return (
    <>
      {waitingIds.length > 0 && (
        <CancelWaiting className="m-2 self-start" jobIds={waitingIds} run={run} />
      )}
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
            {queue.map(({ id, pipelineId, path, status, startedAt }) => (
              <TableRow key={id}>
                <TableCell className="truncate">{nameOf(pipelineId)}</TableCell>
                <TableCell>
                  <PathText path={path} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={STATUSES[status]} />
                  {startedAt !== undefined && <ElapsedTime startedAt={startedAt} />}
                </TableCell>
                <TableCell className="text-right">
                  <CancelButton
                    key={status}
                    label={`${path} ${status === 'waiting' ? '대기 취소' : '실행 정지'}`}
                    onCancel={() => run(() => window.tagIn.cancelQueued(id))}
                    running={status === 'running'}
                  />
                </TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      </div>
    </>
  );
}
