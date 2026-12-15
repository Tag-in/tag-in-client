import { useState } from 'react';
import { OctagonX, TriangleAlert } from 'lucide-react';
import type { GateFinding } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface GateState {
  name: string;
  findings: GateFinding[];
  tested: number;
  maxIterationsObserved?: number;
}

interface Props {
  state?: GateState;
  names: ReadonlyMap<string, string>;
  onBack: () => void;
  onSave: (isForced: boolean) => void;
}

export function GateDialog({ state, names, onBack, onSave }: Props) {
  const [phrase, setPhrase] = useState('');
  const [isForcing, setForcing] = useState(false);
  const findings = [...(state?.findings ?? [])].sort(
    (left, right) => Number(right.level === 'block') - Number(left.level === 'block'),
  );
  const isBlocked = findings.some((finding) => finding.level === 'block');
  const canForce = phrase === state?.name;

  function back(): void {
    setPhrase('');
    setForcing(false);
    onBack();
  }

  function save(isForced: boolean): void {
    setPhrase('');
    setForcing(false);
    onSave(isForced);
  }

  return (
    <Dialog onOpenChange={(open) => !open && back()} open={state !== undefined}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isBlocked ? '저장하면 위험합니다' : '저장 전에 확인해 주세요'}</DialogTitle>
          <DialogDescription>
            {state?.tested === 0
              ? '시험할 파일이 없었습니다.'
              : `파일 ${state?.tested}개로 미리 실행해 봤습니다. 실제 파일은 바꾸지 않았습니다.`}{' '}
            잠금, 권한, 디스크 공간처럼 실행해야 아는 실패는 알 수 없습니다.
          </DialogDescription>
        </DialogHeader>

        {state?.maxIterationsObserved !== undefined && (
          <p className="text-sm text-muted-foreground">
            파일 하나에서 가장 많이 실행한 반복은 {state.maxIterationsObserved}회입니다.
          </p>
        )}

        <ul className="flex max-h-[40vh] flex-col gap-2 overflow-y-auto">
          {findings.map((finding, index) => {
            const isBlock = finding.level === 'block';
            const Icon = isBlock ? OctagonX : TriangleAlert;
            const nodeName = finding.nodeId === undefined ? undefined : names.get(finding.nodeId);

            return (
              <li
                className={cn(
                  'flex gap-2 rounded-lg bg-muted p-3',
                  isBlock ? 'text-destructive' : 'text-warning',
                )}
                key={index}
              >
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span className="text-foreground">
                  <span className="sr-only">{isBlock ? '저장할 수 없음: ' : '주의: '}</span>
                  {nodeName !== undefined && <strong>{nodeName}: </strong>}
                  {finding.message}
                </span>
              </li>
            );
          })}
        </ul>

        {isBlocked && isForcing && (
          <div className="flex flex-col gap-2">
            <label className="text-destructive" htmlFor="force-phrase">
              그래도 저장하려면 파이프라인 이름 “{state?.name}”을 그대로 입력하세요.
            </label>
            <Input
              autoComplete="off"
              id="force-phrase"
              onChange={(event) => setPhrase(event.target.value)}
              value={phrase}
            />
          </div>
        )}

        <DialogFooter className="items-center sm:justify-between">
          {isBlocked ? (
            <Button
              className="text-xs text-muted-foreground"
              disabled={isForcing && !canForce}
              onClick={() => (isForcing ? save(true) : setForcing(true))}
              variant="ghost"
            >
              {isForcing ? '그래도 저장' : '위험을 알고 그래도 저장…'}
            </Button>
          ) : (
            <Button onClick={() => save(false)} variant="outline">
              확인하고 저장
            </Button>
          )}
          <Button autoFocus onClick={back}>
            돌아가서 고치기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
