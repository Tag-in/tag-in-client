import type { UndoOutcome } from '../../../shared/ipc/index.ts';

export interface Report {
  action: 'undo' | 'retry';
  outcomes: UndoOutcome[];
}

const MESSAGES = {
  undo: { done: '개를 되돌렸습니다.', failed: '개는 되돌리지 못했습니다.' },
  retry: { done: '개를 재시도했습니다.', failed: '개는 실패했습니다.' },
};

export function RunReport({ report: { action, outcomes } }: { report: Report }) {
  const failed = outcomes.filter(({ error }) => error !== undefined);
  const notices = outcomes.flatMap((outcome) => outcome.notices);
  const done = outcomes.length - failed.length;
  const messages = MESSAGES[action];

  return (
    <div role="status" className="flex flex-col gap-1">
      <p>
        {done}
        {messages.done}
        {failed.length > 0 && ` ${failed.length}${messages.failed}`}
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
