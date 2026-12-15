import { useCallback, useEffect, useState } from 'react';
import type { RunItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { errorMessage } from '@/lib/error';
import { CancelButton } from './cancel-button.tsx';
import { RunReport, type Report } from './run-report.tsx';
import { RunResult } from './run-result.tsx';
import { RunSteps } from './run-steps.tsx';
import { StatusBadge } from './status-badge.tsx';
import { splitPath } from './file-path.ts';
import { canRetry, canUndo, statusOf } from './status.ts';

interface Props {
  runId: number;
  names: ReadonlyMap<string, string>;
  version: number;
  isBusy: boolean;
  report?: Report;
  opener: HTMLElement;
  onRetry: () => void;
  onUndo: () => void;
  onClose: () => void;
}

export function RunDetail(props: Props) {
  const { runId, names, version, isBusy, report, opener } = props;
  const [item, setItem] = useState<RunItem>();
  const [error, setError] = useState<string>();

  const run = useCallback((command: () => Promise<void>) => {
    setError(undefined);
    command().catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  useEffect(() => {
    run(async () => {
      const [found] = await window.tagIn.listRuns(1, { id: runId });

      setItem(found);
    });
  }, [runId, version, run]);

  const outcomes = report?.outcomes.filter((outcome) => outcome.runId === runId) ?? [];

  function returnFocus(event: Event): void {
    event.preventDefault();
    opener.focus();
  }

  return (
    <Dialog onOpenChange={props.onClose} open>
      <DialogContent
        className="max-h-[85vh] grid-cols-1 overflow-y-auto sm:max-w-2xl"
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug break-all">
            {item === undefined ? `실행 ${runId}` : splitPath(item.sourcePath).name}
          </DialogTitle>
          <DialogDescription>
            {item === undefined
              ? '불러오는 중'
              : `${names.get(item.pipelineId) ?? '삭제된 파이프라인'} · ${new Date(item.startedAt).toLocaleString('ko-KR')} · 실행 ${runId}`}
          </DialogDescription>
        </DialogHeader>

        {error !== undefined && (
          <p className="break-all text-destructive" role="alert">
            {error}
          </p>
        )}

        {report !== undefined && outcomes.length > 0 && (
          <RunReport report={{ action: report.action, outcomes }} />
        )}

        {item !== undefined && (
          <div className="flex min-w-0 flex-col gap-3">
            <div>
              <StatusBadge status={statusOf(item)} />
              {item.isPartlyUndone && <p className="text-xs text-warning">일부 되돌림</p>}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">원래 경로</span>
              <PathText path={item.sourcePath} />
            </div>
            <RunResult runId={runId} path={item.currentPath} run={run} />
            <RunSteps runId={runId} version={version} run={run} />
          </div>
        )}

        {item !== undefined && (item.status === 'running' || canRetry(item) || canUndo(item)) && (
          <DialogFooter>
            {item.status === 'running' && (
              <CancelButton
                label={`실행 ${runId} 취소`}
                onCancel={() => run(() => window.tagIn.cancelRun(runId))}
              />
            )}
            {canRetry(item) && (
              <Button
                disabled={isBusy || !names.has(item.pipelineId)}
                onClick={props.onRetry}
                variant="outline"
              >
                재시도
              </Button>
            )}
            {canUndo(item) && (
              <Button disabled={isBusy} onClick={props.onUndo}>
                되돌리기
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
