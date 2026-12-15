import { useState } from 'react';
import { CircleCheck, CircleDashed, CircleX, FileSearch, type LucideIcon } from 'lucide-react';
import type { FilePreview, PreviewResult, PreviewStep } from '../../../shared/ipc/index.ts';
import { operationLabel } from '../history/status.ts';
import { ArgumentList } from '@/components/argument-list';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { errorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { outcomeOf, type Outcome } from './preview-summary.ts';

const OUTCOMES: Record<Outcome, { label: string; Icon: LucideIcon; tone: string }> = {
  changed: { label: '바뀜', Icon: CircleCheck, tone: 'text-success' },
  unchanged: { label: '그대로', Icon: CircleDashed, tone: 'text-muted-foreground' },
  failed: { label: '실패', Icon: CircleX, tone: 'text-destructive' },
};

function stepLabel({ operation }: PreviewStep): string {
  return operation === 'trash' ? '휴지통으로' : operationLabel(operation);
}

function FileResult({ file }: { file: FilePreview }) {
  const { source, steps, error, iterations } = file;
  const { label, Icon, tone } = OUTCOMES[outcomeOf(file)];

  return (
    <li className="rounded-lg bg-muted p-3">
      <div className="flex items-center gap-2">
        <Icon aria-hidden className={cn('size-4 shrink-0', tone)} />
        <span className={cn('shrink-0 text-xs', tone)}>{label}</span>
        <PathText path={source} />
      </div>
      {iterations !== undefined && (
        <p className="pt-1 pl-6 text-xs text-muted-foreground">반복 {iterations}회</p>
      )}
      {steps.map((step, index) => (
        <div key={index} className="pt-1 pl-6">
          <div className="flex gap-2">
            <span className="shrink-0 text-xs text-muted-foreground">{stepLabel(step)}</span>
            <PathText path={step.to} />
          </div>
          {step.arguments !== undefined && <ArgumentList values={step.arguments} />}
          {step.message && (
            <p
              className={cn(
                'text-xs break-all',
                step.failedNodeId === undefined ? 'text-muted-foreground' : 'text-destructive',
              )}
            >
              {step.message}
            </p>
          )}
        </div>
      ))}
      {error !== undefined && <p className="pt-1 pl-6 text-xs text-destructive">{error}</p>}
    </li>
  );
}

interface Props {
  result?: PreviewResult;
  onClose: () => void;
  onPickFile: () => Promise<void>;
  onCloseAutoFocus: (event: Event) => void;
}

export function PreviewDialog({ result, onClose, onPickFile, onCloseAutoFocus }: Props) {
  const [problem, setProblem] = useState<string>();
  const files = result?.files ?? [];
  const total = result?.total ?? 0;
  const outcomes = files.map(outcomeOf);

  function pick(): void {
    setProblem(undefined);
    onPickFile().catch((reason: unknown) => setProblem(errorMessage(reason)));
  }

  function close(): void {
    setProblem(undefined);
    onClose();
  }

  return (
    <Dialog onOpenChange={(open) => !open && close()} open={result !== undefined}>
      <DialogContent className="sm:max-w-2xl" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>미리보기</DialogTitle>
          <DialogDescription>
            파일 {total}개{total > files.length && ` 중 ${files.length}개`}, 실제 파일은 바꾸지
            않았습니다.
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-3 gap-2">
          {Object.entries(OUTCOMES).map(([outcome, { label }]) => (
            <div key={outcome} className="rounded-lg bg-muted p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {outcomes.filter((other) => other === outcome).length}
              </dd>
            </div>
          ))}
        </dl>

        {total === 0 && (
          <p className="text-muted-foreground">미리 볼 파일이 없습니다. 파일을 골라 보세요.</p>
        )}

        <ul className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto">
          {files.map((file) => (
            <FileResult key={file.source} file={file} />
          ))}
        </ul>

        {problem !== undefined && (
          <p className="text-destructive" role="alert">
            {problem}
          </p>
        )}

        <Button className="justify-self-start" onClick={pick} variant="outline">
          <FileSearch aria-hidden />
          파일 골라 보기
        </Button>
      </DialogContent>
    </Dialog>
  );
}
