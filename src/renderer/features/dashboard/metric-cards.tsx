import {
  CircleCheck,
  CircleX,
  Clock,
  HardDrive,
  Play,
  Power,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { RunStats, Snapshot, StatusCounts } from '../../../shared/ipc/index.ts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isBlocked } from '../pipeline-status.ts';

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

const UNIT_SIZE = 1024;

interface Metric {
  label: string;
  value: string;
  note: string;
  Icon: LucideIcon;
  change?: { text: string; isUp: boolean; isBad: boolean };
}

interface Props {
  snapshot: Snapshot;
  stats?: RunStats;
  days: number;
}

function totalOf({ running, succeeded, failed, undone }: StatusCounts): number {
  return running + succeeded + failed + undone;
}

function successRate(counts: StatusCounts): number | undefined {
  const finished = counts.succeeded + counts.failed;

  return finished === 0 ? undefined : (counts.succeeded / finished) * 100;
}

function formatBytes(bytes: number): string {
  let size = bytes;
  let unit = 0;

  while (size >= UNIT_SIZE && unit < BYTE_UNITS.length - 1) {
    size /= UNIT_SIZE;
    unit += 1;
  }

  return `${size.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} ${BYTE_UNITS[unit]}`;
}

function changeOf(current: number, previous: number, unit: string, isRiseBad = false) {
  const difference = Math.round((current - previous) * 10) / 10;

  if (difference === 0) {
    return undefined;
  }

  const isUp = difference > 0;
  const sign = isUp ? '+' : '';

  return { text: `${sign}${difference}${unit}`, isUp, isBad: isUp === isRiseBad };
}

function metricsOf({ snapshot, stats, days }: Props): Metric[] {
  const period = `최근 ${days}일`;
  const current = stats?.current;
  const previous = stats?.previous;
  const rate = current && successRate(current);
  const previousRate = previous && successRate(previous);
  const running = snapshot.queue.filter((job) => job.status === 'running').length;
  const waiting = snapshot.queue.length - running;
  const enabled = snapshot.pipelines.filter((pipeline) => pipeline.enabled).length;
  const blocked = snapshot.pipelines.filter(isBlocked);

  const runChange = current && previous && changeOf(totalOf(current), totalOf(previous), '건');

  return [
    {
      label: '실행',
      value: current ? totalOf(current).toLocaleString('ko-KR') : '–',
      note: runChange ? `${period}, 이전 기간 대비` : period,
      Icon: Play,
      change: runChange,
    },
    {
      label: '성공률',
      value: rate === undefined ? '–' : `${Math.round(rate * 10) / 10}%`,
      note: `성공 ${current?.succeeded ?? 0}건`,
      Icon: CircleCheck,
      change:
        rate === undefined || previousRate === undefined
          ? undefined
          : changeOf(rate, previousRate, '%p'),
    },
    {
      label: '실패',
      value: current ? current.failed.toLocaleString('ko-KR') : '–',
      note: period,
      Icon: CircleX,
      change: current && previous && changeOf(current.failed, previous.failed, '건', true),
    },
    {
      label: '처리한 용량',
      value: stats ? formatBytes(stats.bytes) : '–',
      note: `${period}의 결과 파일`,
      Icon: HardDrive,
    },
    {
      label: '처리 중 · 대기',
      value: `${running} · ${waiting}`,
      note: '지금 대기열',
      Icon: Clock,
    },
    {
      label: '켜진 파이프라인',
      value: `${enabled} / ${snapshot.pipelines.length}`,
      note: snapshot.paused ? '감시 일시정지 중' : '감시 중',
      Icon: Power,
    },
    {
      label: '설정 필요',
      value: String(blocked.length),
      note: '폴더나 승인을 확인할 항목',
      Icon: TriangleAlert,
    },
    {
      label: '되돌림',
      value: current ? current.undone.toLocaleString('ko-KR') : '–',
      note: period,
      Icon: Undo2,
    },
  ];
}

export function MetricCards(props: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs @xl/main:grid-cols-2 @3xl/main:grid-cols-4 dark:*:data-[slot=card]:bg-card">
      {metricsOf(props).map(({ label, value, note, Icon, change }) => (
        <Card key={label}>
          <CardHeader>
            <CardTitle>
              <div className="flex size-7 items-center justify-center rounded-lg border bg-muted text-muted-foreground">
                <Icon aria-hidden className="size-4" />
              </div>
            </CardTitle>
            <CardDescription>{label}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-3xl leading-none font-medium tracking-tight tabular-nums">
                {value}
              </div>
              {change !== undefined && (
                <Badge variant={change.isBad ? 'destructive' : 'default'}>
                  {change.isUp && <TrendingUp aria-hidden />}
                  {!change.isUp && <TrendingDown aria-hidden />}
                  {change.text}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{note}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
