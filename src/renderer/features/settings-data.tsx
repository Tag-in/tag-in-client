import { useState } from 'react';
import { Braces, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { JsonDialog } from './json/json-dialog.tsx';
import { SettingsCard, SettingsRow } from './settings-card.tsx';

interface Props {
  run: (command: () => Promise<void>) => void;
}

const FILES = {
  settings: {
    label: '설정 파일',
    summary: '허용 폴더와 켜 둔 파이프라인이 들어 있습니다.',
    title: 'settings.json',
    description:
      '허용 폴더를 늘리거나 파이프라인을 켜면 확인 창이 뜹니다. 저장 전 내용은 .bak 파일로 남습니다.',
  },
  programs: {
    label: '프로그램 목록',
    summary: '등록한 프로그램의 경로와 확인 값이 들어 있습니다.',
    title: 'programs.json',
    description:
      '새 경로는 확인 창을 거치고 해시는 저장할 때 다시 계산합니다. 명령 승인 기록은 바꿀 수 없습니다.',
  },
};

type FileKind = keyof typeof FILES;

export function DataSettings({ run }: Props) {
  const [editing, setEditing] = useState<FileKind>();

  return (
    <SettingsCard description="설정과 기록이 저장되는 파일을 관리합니다." title="데이터">
      {(Object.keys(FILES) as FileKind[]).map((kind) => (
        <SettingsRow description={FILES[kind].summary} key={kind} title={FILES[kind].label}>
          <Button
            aria-label={`${FILES[kind].label} 직접 편집`}
            onClick={() => setEditing(kind)}
            variant="outline"
          >
            <Braces aria-hidden className="size-4" />
            직접 편집
          </Button>
        </SettingsRow>
      ))}

      <SettingsRow
        description="파이프라인, 설정, 실행 기록이 저장된 폴더를 엽니다."
        title="데이터 폴더"
      >
        <Button onClick={() => run(() => window.tagIn.openDataFolder())} variant="outline">
          <FolderOpen aria-hidden className="size-4" />
          폴더 열기
        </Button>
      </SettingsRow>

      {editing !== undefined && (
        <JsonDialog
          description={FILES[editing].description}
          onClose={() => setEditing(undefined)}
          target={{ kind: editing }}
          title={FILES[editing].title}
        />
      )}
    </SettingsCard>
  );
}
