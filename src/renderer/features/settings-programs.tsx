import { FilePlus2, SquareTerminal, TriangleAlert } from 'lucide-react';
import type { Snapshot } from '../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SettingsCard, SettingsEmpty } from './settings-card.tsx';
import { usageLabel } from './settings-usage.ts';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
}

export function ProgramSettings({ snapshot, run }: Props) {
  const { programs, programsError } = snapshot;

  return (
    <SettingsCard
      action={
        <Button onClick={() => run(() => window.tagIn.addProgram())} variant="outline">
          <FilePlus2 aria-hidden className="size-4" />
          프로그램 추가
        </Button>
      }
      description="명령 노드는 여기에 등록한 프로그램만 실행합니다. 프로그램은 허용 폴더의 제한을 받지 않습니다."
      title="등록 프로그램"
    >
      {programsError !== undefined && (
        <p className="border-t border-border px-4 py-3 text-destructive" role="alert">
          프로그램 목록을 읽지 못했습니다. "데이터와 정보" 탭에서 프로그램 목록을 직접 고쳐 주세요.
          ({programsError})
        </p>
      )}

      {programs.length === 0 && programsError === undefined && (
        <SettingsEmpty title="등록한 프로그램이 없습니다.">
          명령 노드를 쓰려면 실행할 프로그램을 먼저 등록해 주세요.
        </SettingsEmpty>
      )}

      <ul>
        {programs.map((program) => (
          <li
            className="flex items-center gap-3 border-t border-border px-4 py-3 motion-safe:animate-in motion-safe:fade-in-0"
            key={program.id}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
              <SquareTerminal aria-hidden className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{program.name}</p>
              <div className="text-muted-foreground">
                <PathText path={program.path} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {program.isInterpreter && (
                  <Badge className="text-warning" variant="outline">
                    <TriangleAlert aria-hidden />
                    셸·인터프리터
                  </Badge>
                )}
                {usageLabel(program.useCount)}
              </div>
            </div>
            <Button
              aria-label={`${program.name} 등록 해제`}
              className="shrink-0 text-muted-foreground"
              onClick={() => run(() => window.tagIn.removeProgram(program.id))}
              variant="ghost"
            >
              등록 해제
            </Button>
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}
