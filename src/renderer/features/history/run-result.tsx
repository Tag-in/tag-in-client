import { useEffect, useState } from 'react';
import { Copy, FolderOpen } from 'lucide-react';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';

interface Props {
  runId: number;
  path: string;
  run: (command: () => Promise<void>) => void;
}

export function RunResult({ runId, path, run }: Props) {
  const [platform, setPlatform] = useState<string>();
  const [copiedPath, setCopiedPath] = useState<string>();

  useEffect(() => {
    run(async () => {
      const info = await window.tagIn.appInfo();

      setPlatform(info.platform);
    });
  }, [run]);

  const fileManager = platform === 'darwin' ? 'Finder' : '탐색기';

  function copy(): void {
    run(async () => {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
    });
  }

  return (
    <div className="mb-1 flex flex-col gap-2 border-b border-border pb-4">
      <span className="text-xs text-muted-foreground">결과 위치</span>
      <PathText path={path} />
      <div className="flex flex-wrap gap-2">
        {platform !== undefined && (
          <Button onClick={() => run(() => window.tagIn.revealRun(runId))} variant="outline">
            <FolderOpen aria-hidden className="size-4" />
            {fileManager}에서 보기
          </Button>
        )}
        <Button onClick={copy} variant="outline">
          <Copy aria-hidden className="size-4" />
          <span aria-live="polite">{copiedPath === path ? '복사됨' : '경로 복사'}</span>
        </Button>
      </div>
    </div>
  );
}
