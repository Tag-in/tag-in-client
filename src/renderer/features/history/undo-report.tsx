import type { UndoOutcome } from '../../../shared/ipc/index.ts';

export function UndoReport({ outcomes }: { outcomes: UndoOutcome[] }) {
  if (outcomes.length === 0) {
    return null;
  }

  const failed = outcomes.filter(({ error }) => error !== undefined);
  const notices = outcomes.flatMap((outcome) => outcome.notices);
  const done = outcomes.length - failed.length;

  return (
    <div role="status" className="flex flex-col gap-1 border-b border-border px-4 py-3">
      <p>
        {done}개를 되돌렸습니다.
        {failed.length > 0 && ` ${failed.length}개는 되돌리지 못했습니다.`}
      </p>
      {failed.map(({ runId, error }) => (
        <p key={runId} className="break-all text-destructive">
          실행 {runId}: {error}
        </p>
      ))}
      {notices.map((notice) => (
        <p key={notice} className="break-all text-muted-foreground">
          {notice}
        </p>
      ))}
    </div>
  );
}
