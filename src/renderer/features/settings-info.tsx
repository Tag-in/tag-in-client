import { useEffect, useState } from 'react';
import { Check, Copy, Info, Keyboard } from 'lucide-react';
import type { AppInfo } from '../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import { SettingsCard } from './settings-card.tsx';
import { IntroDialog } from './shell/intro-dialog.tsx';
import { ShortcutDialog } from './shell/shortcut-dialog.tsx';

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
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [isIntroOpen, setIntroOpen] = useState(false);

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
    <SettingsCard
      action={
        <div className="flex gap-2">
          <Button onClick={() => setHelpOpen(true)} variant="outline">
            <Keyboard aria-hidden className="size-4" />
            단축키 안내
          </Button>
          <Button onClick={() => setIntroOpen(true)} variant="outline">
            <Info aria-hidden className="size-4" />
            시작 안내
          </Button>
          <Button onClick={copy} variant="outline">
            <CopyIcon aria-hidden className="size-4" />
            {isCopied ? '복사했습니다' : '버전 복사'}
          </Button>
        </div>
      }
      description="문제를 알릴 때 버전 정보를 함께 보내 주세요."
      title="정보"
    >
      <dl className="grid grid-cols-2 gap-3 border-t border-border p-4 sm:grid-cols-4">
        {rows.map(([name, version]) => (
          <div key={name}>
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="font-mono">{version}</dd>
          </div>
        ))}
      </dl>
      <ShortcutDialog onOpenChange={setHelpOpen} open={isHelpOpen} />
      <IntroDialog onClose={() => setIntroOpen(false)} open={isIntroOpen} />
    </SettingsCard>
  );
}
