import { useEffect, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import type { AppInfo, Snapshot } from '../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
}

export function Settings({ snapshot, run }: Props) {
  const { allowedFolders } = snapshot;
  const [info, setInfo] = useState<AppInfo>();

  useEffect(() => {
    window.tagIn.appInfo().then(setInfo, console.error);
  }, []);

  return (
    <section className="flex flex-col items-start gap-4">
      <h1 className="text-xl font-semibold">설정</h1>
      <h2 className="font-medium">허용 폴더</h2>
      <p className="text-muted-foreground">
        파이프라인은 여기에 등록한 폴더와 그 하위 폴더의 파일만 다룹니다.
      </p>

      {allowedFolders.length === 0 && (
        <p className="text-muted-foreground">등록한 폴더가 없습니다.</p>
      )}

      <ul className="w-full">
        {allowedFolders.map((folder) => (
          <li key={folder} className="flex h-9 items-center justify-between gap-2">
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
          </li>
        ))}
      </ul>

      <Button onClick={() => run(() => window.tagIn.addFolder())}>
        <FolderPlus aria-hidden className="size-4" />
        폴더 추가
      </Button>

      {info !== undefined && (
        <p className="text-xs text-muted-foreground">
          Electron {info.electronVersion} · Node.js {info.nodeVersion} · SQLite {info.sqliteVersion}
        </p>
      )}
    </section>
  );
}
