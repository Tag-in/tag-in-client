import { FilePlus2, FolderPlus, TriangleAlert, X } from 'lucide-react';
import type { Snapshot } from '../../shared/ipc/index.ts';
import { PageHeader } from '@/components/page-header';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { DataSettings } from './settings-data.tsx';
import { InfoSettings } from './settings-info.tsx';
import { StartSettings, ThemeSettings } from './settings-preferences.tsx';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
}

export function Settings({ snapshot, run }: Props) {
  const { allowedFolders, deniedFolders, accessGuide } = snapshot;
  const { preferences, programs, programsError } = snapshot;

  return (
    <section className="flex flex-col">
      <PageHeader title="설정" />

      <ThemeSettings preferences={preferences} run={run} />
      <StartSettings preferences={preferences} run={run} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2>허용 폴더</h2>
          <p className="text-muted-foreground">
            파이프라인은 여기에 등록한 폴더와 그 하위 폴더의 파일만 다룹니다.
          </p>
        </div>
        <Button onClick={() => run(() => window.tagIn.addFolder())}>
          <FolderPlus aria-hidden className="size-4" />
          폴더 추가
        </Button>
      </div>

      {allowedFolders.length === 0 && (
        <p className="border-b border-border px-4 py-2 text-muted-foreground">
          등록한 폴더가 없습니다.
        </p>
      )}

      <ul>
        {allowedFolders.map((folder) => (
          <li key={folder} className="border-b border-border pr-2 pl-4">
            <div className="flex h-9 items-center justify-between gap-2">
              <PathText path={folder} />
              <Button
                aria-label={`${folder} 허용 해제`}
                className="shrink-0"
                onClick={() => run(() => window.tagIn.removeFolder(folder))}
                variant="ghost"
              >
                <X aria-hidden className="size-4" />
                허용 해제
              </Button>
            </div>
            {deniedFolders.includes(folder) && (
              <p className="flex gap-2 pb-2 text-xs text-warning">
                <TriangleAlert aria-hidden className="size-4 shrink-0" />
                <span>읽을 권한이 없습니다. {accessGuide}</span>
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h2>등록 프로그램</h2>
          <p className="text-muted-foreground">
            명령 노드는 여기에 등록한 프로그램만 실행합니다. 프로그램은 허용 폴더의 제한을 받지
            않습니다.
          </p>
        </div>
        <Button onClick={() => run(() => window.tagIn.addProgram())} variant="outline">
          <FilePlus2 aria-hidden className="size-4" />
          프로그램 추가
        </Button>
      </div>

      {programsError !== undefined && (
        <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
          프로그램 목록을 읽지 못했습니다. 아래 "프로그램 목록 JSON 편집"으로 고쳐 주세요. (
          {programsError})
        </p>
      )}

      {programs.length === 0 && programsError === undefined && (
        <p className="border-b border-border px-4 py-2 text-muted-foreground">
          등록한 프로그램이 없습니다.
        </p>
      )}

      <ul>
        {programs.map((program) => (
          <li
            key={program.id}
            className="flex min-h-9 items-center justify-between gap-2 border-b border-border pr-2 pl-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="shrink-0">{program.name}</span>
              {program.isInterpreter && (
                <span className="flex shrink-0 items-center gap-1 text-warning">
                  <TriangleAlert aria-hidden className="size-4" />
                  셸·인터프리터
                </span>
              )}
              <PathText path={program.path} />
            </div>
            <Button
              aria-label={`${program.name} 등록 해제`}
              className="shrink-0"
              onClick={() => run(() => window.tagIn.removeProgram(program.id))}
              variant="ghost"
            >
              <X aria-hidden className="size-4" />
              등록 해제
            </Button>
          </li>
        ))}
      </ul>

      <DataSettings />
      <InfoSettings run={run} />
    </section>
  );
}
