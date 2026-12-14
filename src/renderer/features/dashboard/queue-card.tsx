import type { QueuedJob } from '../../../shared/ipc/index.ts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { QueueList } from '../history/queue-list.tsx';

interface Props {
  queue: QueuedJob[];
  nameOf: (pipelineId: string) => string;
  run: (command: () => Promise<void>) => void;
}

export function QueueCard({ queue, nameOf, run }: Props) {
  return (
    <Card className="pb-0 shadow-xs">
      <CardHeader className="border-b">
        <CardTitle className="leading-none">대기열</CardTitle>
        <CardDescription>처리 중이거나 기다리는 파일 {queue.length}개</CardDescription>
      </CardHeader>
      <CardContent className="-mt-(--card-spacing) px-0 [&>p]:border-b-0">
        <QueueList nameOf={nameOf} queue={queue} run={run} />
      </CardContent>
    </Card>
  );
}
