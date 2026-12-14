import { useEffect, useState } from 'react';
import type { CardId, SavedCard } from '../../../shared/dashboard/index.ts';
import type { RunItem, RunStats, Snapshot, StatsDays } from '../../../shared/ipc/index.ts';
import type { View } from '../shell/views.ts';
import { operationLabel } from '../history/status.ts';
import { Attention } from './attention.tsx';
import { CardBoard, type BoardCard } from './card-board.tsx';
import { CountChart } from './count-chart.tsx';
import { MetricCards } from './metric-cards.tsx';
import { PipelineStatusCard } from './pipeline-status-card.tsx';
import { QueueCard } from './queue-card.tsx';
import { RecentRuns } from './recent-runs.tsx';
import { RunTrend } from './run-trend.tsx';
import { SystemCard } from './system-card.tsx';

const RECENT_LIMIT = 8;

const FAILED_LIMIT = 5;

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
  onOpen: (view: View, pipelineId?: string) => void;
  onEdit: (id: string) => void;
}

export function Dashboard({ snapshot, run, onOpen, onEdit }: Props) {
  const { version, pipelines } = snapshot;
  const [days, setDays] = useState<StatsDays>(30);
  const [stats, setStats] = useState<RunStats>();
  const [recent, setRecent] = useState<RunItem[]>([]);
  const [failed, setFailed] = useState<RunItem[]>([]);

  useEffect(() => {
    if (snapshot.monitorError !== undefined) {
      return;
    }

    run(async () => {
      const [nextStats, nextRecent, nextFailed] = await Promise.all([
        window.tagIn.runStats(days),
        window.tagIn.listRuns(RECENT_LIMIT, {}),
        window.tagIn.listRuns(FAILED_LIMIT, { status: 'failed' }),
      ]);

      setStats(nextStats);
      setRecent(nextRecent);
      setFailed(nextFailed);
    });
  }, [days, version, snapshot.monitorError, run]);

  const names = new Map(pipelines.map(({ id, name }) => [id, name]));
  const nameOf = (id: string) => names.get(id) ?? '삭제된 파이프라인';

  const byPipeline = (stats?.pipelines ?? []).map((counts) => ({
    label: nameOf(counts.pipelineId),
    count: counts.succeeded + counts.failed + counts.undone + counts.running,
  }));
  const byOperation = (stats?.operations ?? []).map(({ operation, count }) => ({
    label: operationLabel(operation),
    count,
  }));
  const byExtension = (stats?.extensions ?? []).map(({ name, count }) => ({
    label: name === '' ? '확장자 없음' : name,
    count,
  }));
  const byHour = (stats?.hours ?? []).map((count, hour) => ({ label: `${hour}시`, count }));

  const cards: Record<CardId, BoardCard> = {
    metrics: {
      title: '지표',
      content: <MetricCards days={days} snapshot={snapshot} stats={stats} />,
    },
    trend: {
      title: '실행 추이',
      content: <RunTrend daily={stats?.daily ?? []} days={days} onDaysChange={setDays} />,
    },
    attention: {
      title: '확인 필요',
      content: <Attention failed={failed} nameOf={nameOf} onOpen={onOpen} snapshot={snapshot} />,
    },
    pipelines: {
      title: '파이프라인',
      content: <PipelineStatusCard onEdit={onEdit} pipelines={pipelines} run={run} />,
    },
    queue: {
      title: '대기열',
      content: <QueueCard nameOf={nameOf} queue={snapshot.queue} run={run} />,
    },
    byPipeline: {
      title: '파이프라인별 실행',
      content: <CountChart data={byPipeline} isHorizontal title="파이프라인별 실행" />,
    },
    byOperation: {
      title: '작업별 처리',
      content: <CountChart data={byOperation} isHorizontal title="작업별 처리" />,
    },
    byExtension: {
      title: '파일 종류',
      content: <CountChart data={byExtension} isHorizontal title="파일 종류" />,
    },
    byHour: {
      title: '시간대별 실행',
      content: <CountChart data={byHour} title="시간대별 실행" />,
    },
    recent: {
      title: '최근 실행',
      content: <RecentRuns nameOf={nameOf} onOpen={onOpen} runs={recent} />,
    },
    system: {
      title: '환경',
      content: <SystemCard onOpen={onOpen} snapshot={snapshot} />,
    },
  };

  function saveLayout(dashboard: SavedCard[]): Promise<void> {
    return new Promise((resolve, reject) => {
      run(async () => {
        try {
          await window.tagIn.changePreferences({ dashboard });
          resolve();
        } catch (error) {
          reject(error);
          throw error;
        }
      });
    });
  }

  return (
    <div
      className="@container/main mx-auto flex w-full max-w-screen-2xl flex-col gap-4 p-4 md:gap-6 md:p-6"
      data-testid="dashboard"
    >
      <h1 className="sr-only">대시보드</h1>

      <CardBoard cards={cards} layout={snapshot.preferences.dashboard} onChange={saveLayout} />
    </div>
  );
}
