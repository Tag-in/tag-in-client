import { useEffect, useState } from 'react';
import type { StepItem } from '../../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { StatusBadge } from './status-badge.tsx';
import { formatBytes } from '@/lib/size';
import { cn } from '@/lib/utils';
import { operationLabel, STATUSES } from './status.ts';

interface Props {
  runId: number;
  version: number;
  run: (command: () => Promise<void>) => void;
}

function Output({ label, text }: { label: string; text: string }) {
  return (
    <details>
      <summary className="cursor-pointer rounded-sm text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {label}
      </summary>
      <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 font-mono text-xs break-all whitespace-pre-wrap">
        {text}
      </pre>
    </details>
  );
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
    <ol className="flex flex-col motion-safe:animate-in motion-safe:fade-in-0">
      {steps.map(({ id, operation, from, to, size, status, error, message, stdout, stderr }) => (
        <li
          key={id}
          className="relative ml-1 flex min-w-0 flex-col gap-1 border-l border-border pb-4 pl-4 last:border-transparent last:pb-0"
        >
          <span
            aria-hidden
            className={cn(
              'absolute top-1.5 -left-[5px] size-2.5 rounded-full bg-current',
              STATUSES[status].color,
            )}
          />
          <div className="flex items-center gap-2">
            <span>{operationLabel(operation)}</span>
            <StatusBadge status={STATUSES[status]} />
            {to !== undefined && status === 'succeeded' && (
              <span className="text-xs text-muted-foreground">{formatBytes(size)}</span>
            )}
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
          {message && <p className="break-all text-muted-foreground">{message}</p>}
          {stdout !== undefined && <Output label="표준 출력" text={stdout} />}
          {stderr !== undefined && <Output label="오류 출력" text={stderr} />}
        </li>
      ))}
    </ol>
  );
}
