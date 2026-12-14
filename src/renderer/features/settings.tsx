import { useEffect, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import type { AppInfo, Snapshot } from '../../shared/ipc/index.ts';
import { PageHeader } from '@/components/page-header';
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
    <section className="flex flex-col">
      <PageHeader title="설정">
        <Button onClick={() => run(() => window.tagIn.addFolder())}>
          <FolderPlus aria-hidden className="size-4" />
          폴더 추가
        </Button>
      </PageHeader>

      <div className="border-b border-border px-4 py-3">
        <h2 className="font-medium">허용 폴더</h2>
        <p className="text-muted-foreground">
          파이프라인은 여기에 등록한 폴더와 그 하위 폴더의 파일만 다룹니다.
        </p>
      </div>

      {allowedFolders.length === 0 && (
        <p className="border-b border-border px-4 py-2 text-muted-foreground">
          등록한 폴더가 없습니다.
        </p>
      )}

      <ul>
        {allowedFolders.map((folder) => (
          <li
            key={folder}
            className="flex h-9 items-center justify-between gap-2 border-b border-border pr-2 pl-4"
          >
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

      {info !== undefined && (
        <p className="px-4 py-2 text-xs text-muted-foreground">
          Electron {info.electronVersion} · Node.js {info.nodeVersion} · SQLite {info.sqliteVersion}
        </p>
      )}
    </section>
  );
}
