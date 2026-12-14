import { useEffect, useState } from 'react';
import { History as HistoryIcon, SearchX } from 'lucide-react';
import type { RunItem, Snapshot } from '../../../shared/ipc/index.ts';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { errorMessage } from '@/lib/error';
import { EMPTY_FILTER, RunFilterBar, toRunFilter, type FilterValues } from './run-filter.tsx';
import { QueueList } from './queue-list.tsx';
import { RunRow } from './run-row.tsx';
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
  const isAllSelected = undoable.length > 0 && selectedIds.length === undoable.length;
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
    <section className="flex flex-col">
      <PageHeader title="실행 기록">
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={isBusy || retryableIds.length === 0}
            onClick={() => retry(retryableIds)}
            variant="outline"
          >
            선택한 실행 {retryableIds.length}개 재시도
          </Button>
          <Button disabled={isBusy || selectedIds.length === 0} onClick={() => undo(selectedIds)}>
            선택한 실행 {selectedIds.length}개 되돌리기
          </Button>
        </div>
      </PageHeader>

      {report !== undefined && (
        <div className="border-b border-border px-4 py-3">
          <RunReport report={report} />
        </div>
      )}

      <h2 className="border-b border-border px-4 py-2 text-xs text-muted-foreground">대기열</h2>
      <QueueList queue={queue} nameOf={nameOf} run={run} />

      <h2 className="border-y border-border px-4 py-2 text-xs text-muted-foreground">기록</h2>

      <RunFilterBar values={filter} pipelines={pipelines} onChange={changeFilter} />

      {runs === undefined && <p className="px-4 py-3 text-muted-foreground">불러오는 중</p>}

      {runs?.length === 0 && !isFiltered && (
        <Empty className="border-b border-border" data-testid="empty-runs">
          <HistoryIcon aria-hidden />
          <p className="text-foreground">아직 실행 기록이 없습니다.</p>
          <p>파이프라인을 켜고 감시 폴더에 파일을 넣어 주세요.</p>
        </Empty>
      )}

      {runs?.length === 0 && isFiltered && (
        <Empty className="border-b border-border" data-testid="no-matching-runs">
          <SearchX aria-hidden />
          <p className="text-foreground">조건에 맞는 기록이 없습니다.</p>
          <p>검색어나 필터를 바꿔 주세요.</p>
        </Empty>
      )}

      {runs !== undefined && runs.length > 0 && (
        <div className="overflow-x-auto">
          <Table className="min-w-4xl table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    aria-label="모두 선택"
                    checked={isAllSelected}
                    className="size-4 accent-primary"
                    disabled={undoable.length === 0}
                    onChange={(event) => selectAll(event.target.checked)}
                    type="checkbox"
                  />
                </TableHead>
                <TableHead className="w-40">시각</TableHead>
                <TableHead className="w-32">파이프라인</TableHead>
                <TableHead>파일</TableHead>
                <TableHead className="w-28">상태</TableHead>
                <TableHead className="w-44">
                  <span className="sr-only">동작</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <tbody>
              {runs.map((item) => (
                <RunRow
                  key={item.id}
                  item={item}
                  name={nameOf(item.pipelineId)}
                  isDeleted={!names.has(item.pipelineId)}
                  isBusy={isBusy}
                  isSelected={selected.has(item.id)}
                  onOpen={(opener) => setDetail({ runId: item.id, opener })}
                  onSelect={(isSelected) => select(item.id, isSelected)}
                  onRetry={() => retry([item.id])}
                  onUndo={() => undo([item.id])}
                  run={run}
                />
              ))}
            </tbody>
          </Table>
        </div>
      )}

      {runs !== undefined && runs.length === limit && (
        <Button
          className="m-4 self-start"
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
