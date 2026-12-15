import { useEffect, useState } from 'react';
import { History as HistoryIcon, SearchX, X } from 'lucide-react';
import type { RunItem, Snapshot } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { errorMessage } from '@/lib/error';
import { EMPTY_FILTER, RunFilterBar, toRunFilter, type FilterValues } from './run-filter.tsx';
import { QueuePanel } from './queue-panel.tsx';
import { RunSelection } from './run-selection.tsx';
import { RunTable } from './run-table.tsx';
import { RunDetail } from './run-detail.tsx';
import { RunReport, type Report } from './run-report.tsx';
import { canRetry, canUndo } from './status.ts';

const PAGE_SIZE = 100;

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
  initialPipelineId?: string;
}

export function History({ snapshot, run, initialPipelineId = '' }: Props) {
  const { version, queue, pipelines } = snapshot;
  const [runs, setRuns] = useState<RunItem[]>();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [detail, setDetail] = useState<{ runId: number; opener: HTMLElement }>();
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [report, setReport] = useState<Report>();
  const [isBusy, setBusy] = useState(false);
  const [filter, setFilter] = useState({ ...EMPTY_FILTER, pipelineId: initialPipelineId });

  useEffect(() => {
    run(async () => setRuns(await window.tagIn.listRuns(limit, toRunFilter(filter))));
  }, [limit, filter, version, run]);

  const names = new Map(pipelines.map(({ id, name }) => [id, name]));
  const nameOf = (id: string) => names.get(id) ?? '삭제된 파이프라인';

  const undoable = (runs ?? []).filter(canUndo);
  const selectedRuns = undoable.filter(({ id }) => selected.has(id));
  const selectedIds = selectedRuns.map(({ id }) => id);
  const retryableIds = selectedRuns
    .filter((item) => canRetry(item) && names.has(item.pipelineId))
    .map(({ id }) => id);
  const isFiltered = Object.keys(toRunFilter(filter)).length > 0;

  function changeFilter(next: FilterValues): void {
    setFilter(next);
    setLimit(PAGE_SIZE);
    setSelected(new Set());
  }

  function work(command: () => Promise<void>): void {
    setBusy(true);
    setReport(undefined);
    run(() => command().finally(() => setBusy(false)));
  }

  function undo(ids: number[]): void {
    work(async () => {
      try {
        const outcomes = await window.tagIn.undoRuns(ids);

        if (outcomes === undefined) {
          return;
        }

        setReport({ action: 'undo', outcomes });
        setSelected(new Set());
      } catch (reason) {
        const error = errorMessage(reason);
        const outcomes = ids.map((runId) => ({ runId, notices: [], error }));

        setReport({ action: 'undo', outcomes });
      }
    });
  }

  function retry(ids: number[]): void {
    work(async () => {
      const outcomes = [];

      for (const runId of ids) {
        try {
          await window.tagIn.retryRun(runId);
          outcomes.push({ runId, notices: [] });
        } catch (reason) {
          outcomes.push({ runId, notices: [], error: errorMessage(reason) });
        }
      }

      setReport({ action: 'retry', outcomes });
      setSelected(new Set());
    });
  }

  function select(id: number, isSelected: boolean): void {
    const next = new Set(selected);

    if (isSelected) {
      next.add(id);
    } else {
      next.delete(id);
    }

    setSelected(next);
  }

  function selectAll(isSelected: boolean): void {
    const ids = isSelected ? undoable.map(({ id }) => id) : [];

    setSelected(new Set(ids));
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl shrink-0 flex-col gap-4 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">실행 기록</h1>
        <p className="text-muted-foreground">
          감시 폴더에서 처리한 파일입니다. 줄을 누르면 단계별 결과를 봅니다.
        </p>
      </div>

      <QueuePanel queue={queue} runs={runs ?? []} nameOf={nameOf} run={run} />

      <div className="@container overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <RunFilterBar values={filter} pipelines={pipelines} onChange={changeFilter} />

        {selectedIds.length > 0 && (
          <RunSelection
            selectedCount={selectedIds.length}
            retryableCount={retryableIds.length}
            isBusy={isBusy}
            onRetry={() => retry(retryableIds)}
            onUndo={() => undo(selectedIds)}
            onClear={() => setSelected(new Set())}
          />
        )}

        {report !== undefined && (
          <div className="flex items-start gap-2 border-b border-border px-4 py-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2">
            <div className="min-w-0 flex-1 py-1">
              <RunReport report={report} />
            </div>
            <Button
              aria-label="결과 안내 닫기"
              onClick={() => setReport(undefined)}
              size="icon-sm"
              variant="ghost"
            >
              <X aria-hidden />
            </Button>
          </div>
        )}

        {runs === undefined && <p className="px-4 py-3 text-muted-foreground">불러오는 중</p>}

        {runs?.length === 0 && !isFiltered && (
          <Empty data-testid="empty-runs">
            <HistoryIcon aria-hidden />
            <p className="text-foreground">아직 실행 기록이 없습니다.</p>
            <p>파이프라인을 켜고 감시 폴더에 파일을 넣어 주세요.</p>
          </Empty>
        )}

        {runs?.length === 0 && isFiltered && (
          <Empty data-testid="no-matching-runs">
            <SearchX aria-hidden />
            <p className="text-foreground">조건에 맞는 기록이 없습니다.</p>
            <p>검색어나 필터를 바꿔 주세요.</p>
          </Empty>
        )}

        {runs !== undefined && runs.length > 0 && (
          <RunTable
            runs={runs}
            names={names}
            selected={selected}
            isBusy={isBusy}
            onOpen={(runId, opener) => setDetail({ runId, opener })}
            onSelect={select}
            onSelectAll={selectAll}
            onRetry={(runId) => retry([runId])}
            onUndo={(runId) => undo([runId])}
            run={run}
          />
        )}
      </div>

      {runs !== undefined && runs.length === limit && (
        <Button
          className="self-center"
          onClick={() => setLimit(limit + PAGE_SIZE)}
          variant="outline"
        >
          더 보기
        </Button>
      )}

      {detail !== undefined && (
        <RunDetail
          runId={detail.runId}
          opener={detail.opener}
          names={names}
          version={version}
          isBusy={isBusy}
          report={report}
          onRetry={() => retry([detail.runId])}
          onUndo={() => undo([detail.runId])}
          onClose={() => setDetail(undefined)}
        />
      )}
    </section>
  );
}
