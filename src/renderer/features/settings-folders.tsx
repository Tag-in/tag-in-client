import { Check, Folder, FolderPlus, TriangleAlert } from 'lucide-react';
import type { Snapshot } from '../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SettingsCard, SettingsEmpty } from './settings-card.tsx';
import { usageLabel } from './settings-usage.ts';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
}

const STATES = {
  usable: { label: '사용 가능', Icon: Check, tone: 'text-success' },
  denied: { label: '읽기 권한 없음', Icon: TriangleAlert, tone: 'text-warning' },
  missing: { label: '찾을 수 없음', Icon: TriangleAlert, tone: 'text-destructive' },
};

const MISSING_GUIDE =
  '폴더를 옮겼거나 지운 것 같습니다. 원래 위치에 다시 만들거나, 허용을 해제한 뒤 새 폴더를 추가해 주세요.';

function folderName(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part !== '');

  return parts.at(-1) ?? path;
}

export function FolderSettings({ snapshot, run }: Props) {
  const { allowedFolders, deniedFolders, missingAllowedFolders } = snapshot;
  const { folderUses, accessGuide } = snapshot;

  function stateOf(folder: string): keyof typeof STATES {
    if (deniedFolders.includes(folder)) {
      return 'denied';
    }

    if (missingAllowedFolders.includes(folder)) {
      return 'missing';
    }

    return 'usable';
  }

  return (
    <SettingsCard
      action={
        <Button onClick={() => run(() => window.tagIn.addFolder())}>
          <FolderPlus aria-hidden className="size-4" />
          폴더 추가
        </Button>
      }
      description="파이프라인은 여기에 등록한 폴더와 그 하위 폴더의 파일만 다룹니다."
      title="허용 폴더"
    >
      {allowedFolders.length === 0 && (
        <SettingsEmpty title="아직 허용한 폴더가 없습니다.">
          폴더를 하나 추가해야 파이프라인을 켤 수 있습니다.
        </SettingsEmpty>
      )}

      <ul>
        {allowedFolders.map((folder) => {
          const state = stateOf(folder);
          const { label, Icon, tone } = STATES[state];
          const guide = state === 'denied' ? accessGuide : MISSING_GUIDE;

          return (
            <li
              className="border-t border-border px-4 py-3 motion-safe:animate-in motion-safe:fade-in-0"
              key={folder}
            >
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
                  <Folder aria-hidden className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{folderName(folder)}</p>
                  <div className="text-muted-foreground">
                    <PathText path={folder} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge className={tone} variant="outline">
                      <Icon aria-hidden />
                      {label}
                    </Badge>
                    {usageLabel(folderUses[folder] ?? 0)}
                  </div>
                </div>
                <Button
                  aria-label={`${folder} 허용 해제`}
                  className="shrink-0 text-muted-foreground"
                  onClick={() => run(() => window.tagIn.removeFolder(folder))}
                  variant="ghost"
                >
                  허용 해제
                </Button>
              </div>

              {state !== 'usable' && (
                <p className={cn('mt-2 flex gap-2 rounded-lg bg-muted p-2.5', tone)}>
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span>{guide}</span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </SettingsCard>
  );
}
