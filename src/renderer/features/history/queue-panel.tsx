import type { QueuedJob, RunItem } from '../../../shared/ipc/index.ts';
import { CancelButton } from './cancel-button.tsx';
import { ElapsedTime } from './elapsed-time.tsx';
import { splitPath } from './file-path.ts';
import { CancelWaiting } from './queue-list.tsx';
import { StatusBadge } from './status-badge.tsx';
import { operationLabel, STATUSES } from './status.ts';

interface Props {
  queue: QueuedJob[];
  runs: readonly RunItem[];
  nameOf: (pipelineId: string) => string;
  run: (command: () => Promise<void>) => void;
}

export function QueuePanel({ queue, runs, nameOf, run }: Props) {
  if (queue.length === 0) {
    return null;
  }

  const waitingIds = queue.filter(({ status }) => status === 'waiting').map(({ id }) => id);

  function detailOf({ pipelineId, path, status }: QueuedJob): string {
    const current = runs.find((item) => item.status === 'running' && item.sourcePath === path);
    const step = status === 'running' ? current?.runningStep : undefined;
    const parts = [nameOf(pipelineId), step && operationLabel(step)];

    return parts.filter(Boolean).join(' · ');
  }

  return (
    <section
      aria-label="대기열"
      className="shrink-0 overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2"
    >
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 className="font-semibold">
          대기열
          <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{queue.length}</span>
        </h2>
        {waitingIds.length > 0 && <CancelWaiting jobIds={waitingIds} run={run} />}
      </div>

      <ul className="max-h-48 divide-y divide-border overflow-auto">
        {queue.map((job) => (
          <li
            className="flex items-center gap-3 px-4 py-2 motion-safe:animate-in motion-safe:fade-in-0"
            key={job.id}
          >
            <div className="w-20 shrink-0">
              <StatusBadge status={STATUSES[job.status]} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium" title={job.path}>
                {splitPath(job.path).name}
              </p>
              <p className="truncate text-xs text-muted-foreground">{detailOf(job)}</p>
            </div>
            {job.startedAt !== undefined && <ElapsedTime startedAt={job.startedAt} />}
            <CancelButton
              key={job.status}
              label={`${job.path} ${job.status === 'waiting' ? '대기 취소' : '실행 정지'}`}
              onCancel={() => run(() => window.tagIn.cancelQueued(job.id))}
              running={job.status === 'running'}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
