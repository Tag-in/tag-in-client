import { useEffect, useState } from 'react';
import type { StepItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { StatusBadge } from './status-badge.tsx';
import { operationLabel, STATUSES } from './status.ts';

interface Props {
  runId: number;
  version: number;
  run: (command: () => Promise<void>) => void;
}

export function RunSteps({ runId, version, run }: Props) {
  const [steps, setSteps] = useState<StepItem[]>();

  useEffect(() => {
    run(async () => setSteps(await window.tagIn.runSteps(runId)));
  }, [runId, version, run]);

  if (steps === undefined) {
    return <p className="text-muted-foreground">불러오는 중</p>;
  }

  if (steps.length === 0) {
    return <p className="text-muted-foreground">기록된 단계가 없습니다.</p>;
  }

  return (
    <ol className="flex flex-col gap-2">
      {steps.map(({ id, operation, from, to, status, error }) => (
        <li key={id} className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span>{operationLabel(operation)}</span>
            <StatusBadge status={STATUSES[status]} />
          </div>
          <PathText path={from} />
          {to !== undefined && (
            <div className="flex min-w-0 gap-2">
              <span aria-label="결과" className="text-xs text-muted-foreground">
                →
              </span>
              <PathText path={to} />
            </div>
          )}
          {error !== undefined && <p className="break-all text-destructive">{error}</p>}
        </li>
      ))}
    </ol>
  );
}
