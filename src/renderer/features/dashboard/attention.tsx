import { CircleCheck, CircleX, FileWarning, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { RunItem, Snapshot } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { View } from '../shell/views.ts';

interface Props {
  snapshot: Snapshot;
  failed: RunItem[];
  nameOf: (pipelineId: string) => string;
  onOpen: (view: View, pipelineId?: string) => void;
}

interface Item {
  key: string;
  title: string;
  detail: string;
  Icon: LucideIcon;
  color: string;
  open?: () => void;
}

function itemsOf({ snapshot, failed, nameOf, onOpen }: Props): Item[] {
  const setup = snapshot.pipelines
    .filter((pipeline) => pipeline.missingFolders.length > 0)
    .map((pipeline) => ({
      key: `setup-${pipeline.id}`,
      title: `${pipeline.name}: 설정 필요`,
      detail:
        pipeline.deniedFolders.length > 0
          ? `읽을 권한 없음: ${pipeline.deniedFolders.join(', ')}`
          : pipeline.missingFolders.join(', '),
      Icon: TriangleAlert,
      color: 'text-warning',
      open: () => onOpen('settings'),
    }));
  const commands = snapshot.pipelines.flatMap(({ id, name, commandState }) => {
    if (commandState === undefined) {
      return [];
    }

    const isApproval = commandState === 'approval';

    return {
      key: `command-${id}`,
      title: `${name}: ${isApproval ? '승인 필요' : '설정 필요'}`,
      detail: isApproval ? '명령을 승인해 주세요' : '명령 노드의 프로그램이 등록되어 있지 않습니다',
      Icon: TriangleAlert,
      color: 'text-warning',
      open: () => onOpen('pipelines'),
    };
  });
  const problems = snapshot.pipelines.flatMap((pipeline) => {
    const problem = pipeline.activity?.problem;

    if (problem === undefined) {
      return [];
    }

    return {
      key: `problem-${pipeline.id}`,
      title: pipeline.name,
      detail: problem,
      Icon: TriangleAlert,
      color: 'text-destructive',
      open: () => onOpen('pipelines'),
    };
  });
  const broken = snapshot.brokenFiles.map(({ file, reason }) => ({
    key: `broken-${file}`,
    title: '읽지 못한 파이프라인 파일',
    detail: reason,
    Icon: FileWarning,
    color: 'text-destructive',
    open: () => onOpen('pipelines'),
  }));
  const failures = failed.map((run) => ({
    key: `run-${run.id}`,
    title: `${nameOf(run.pipelineId)}: 실행 실패`,
    detail: run.sourcePath,
    Icon: CircleX,
    color: 'text-destructive',
    open: () => onOpen('history', run.pipelineId),
  }));

  const notification =
    snapshot.notificationProblem === undefined
      ? []
      : [
          {
            key: 'notification',
            title: '알림을 표시하지 못했습니다',
            detail: `${snapshot.notificationProblem} 시스템 설정의 알림에서 Tag-in을 허용해 주세요. 개발 빌드는 알림을 보낼 수 없습니다.`,
            Icon: TriangleAlert,
            color: 'text-warning',
          },
        ];

  return [...notification, ...setup, ...commands, ...problems, ...broken, ...failures];
}

export function Attention(props: Props) {
  const items = itemsOf(props);

  return (
    <Card className="shadow-xs">
      <CardHeader>
        <CardTitle className="leading-none">확인 필요</CardTitle>
        <CardDescription>설정, 문제, 최근 실패</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <CircleCheck aria-hidden className="size-4 text-success" />
            확인할 항목이 없습니다.
          </p>
        )}
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {items.map(({ key, title, detail, Icon, color, open }) => (
            <li key={key} className="flex items-center gap-3 py-1">
              <Icon aria-hidden className={`size-4 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{title}</p>
                <p className="truncate text-xs text-muted-foreground" title={detail}>
                  {detail}
                </p>
              </div>
              {open !== undefined && (
                <Button aria-label={`${title} 보기`} onClick={open} size="sm" variant="outline">
                  보기
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
