import type { RunItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatusBadge } from '../history/status-badge.tsx';
import { STATUSES } from '../history/status.ts';
import type { View } from '../shell/views.ts';

interface Props {
  runs: RunItem[];
  nameOf: (pipelineId: string) => string;
  onOpen: (view: View) => void;
}

export function RecentRuns({ runs, nameOf, onOpen }: Props) {
  return (
    <Card className="pb-0 shadow-xs">
      <CardHeader className="border-b">
        <CardTitle className="leading-none">최근 실행</CardTitle>
        <CardDescription>가장 최근에 처리한 파일</CardDescription>
        <CardAction>
          <Button onClick={() => onOpen('history')} size="sm" variant="outline">
            전체 보기
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="-mt-(--card-spacing) px-0">
        {runs.length === 0 && (
          <p className="px-4 py-3 text-muted-foreground">아직 실행 기록이 없습니다.</p>
        )}
        {runs.length > 0 && (
          <Table className="min-w-lg table-fixed">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>파일</TableHead>
                <TableHead className="w-40">파이프라인</TableHead>
                <TableHead className="w-28">상태</TableHead>
                <TableHead className="w-44">시각</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <TableRow key={run.id}>
                  <TableCell>
                    <PathText path={run.sourcePath} />
                  </TableCell>
                  <TableCell className="truncate">{nameOf(run.pipelineId)}</TableCell>
                  <TableCell>
                    <StatusBadge status={STATUSES[run.status]} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {new Date(run.startedAt).toLocaleString('ko-KR')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
