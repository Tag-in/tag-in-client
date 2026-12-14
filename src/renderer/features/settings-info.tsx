import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AppInfo } from '../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';

interface Props {
  run: (command: () => Promise<void>) => void;
}

function versionRows(info: AppInfo): [string, string][] {
  return [
    ['Tag-in', info.appVersion],
    ['Electron', info.electronVersion],
    ['Node.js', info.nodeVersion],
    ['SQLite', info.sqliteVersion],
  ];
}

export function InfoSettings({ run }: Props) {
  const [info, setInfo] = useState<AppInfo>();
  const [isCopied, setCopied] = useState(false);

  useEffect(() => {
    run(async () => setInfo(await window.tagIn.appInfo()));
  }, [run]);

  if (info === undefined) {
    return null;
  }

  const rows = versionRows(info);

  function copy(): void {
    const lines = rows.map(([name, version]) => `${name} ${version}`);

    run(async () => {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
    });
  }

  const CopyIcon = isCopied ? Check : Copy;

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2>정보</h2>
        <Button onClick={copy} variant="outline">
          <CopyIcon aria-hidden className="size-4" />
          {isCopied ? '복사했습니다' : '버전 복사'}
        </Button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-4 py-3">
        {rows.map(([name, version]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="font-mono">{version}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
