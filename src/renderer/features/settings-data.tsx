import { useState } from 'react';
import { Braces } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { JsonDialog } from './json/json-dialog.tsx';

const FILES = {
  settings: {
    label: '설정 JSON 편집',
    title: 'settings.json',
    description:
      '허용 폴더를 늘리거나 파이프라인을 켜면 확인 창이 뜹니다. 저장 전 내용은 .bak 파일로 남습니다.',
  },
  programs: {
    label: '프로그램 목록 JSON 편집',
    title: 'programs.json',
    description:
      '새 경로는 확인 창을 거치고 해시는 저장할 때 다시 계산합니다. 명령 승인 기록은 바꿀 수 없습니다.',
  },
};

type FileKind = keyof typeof FILES;

export function DataSettings() {
  const [editing, setEditing] = useState<FileKind>();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
      <div>
        <h2>데이터</h2>
        <p className="text-muted-foreground">설정 파일을 직접 고칩니다.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(FILES) as FileKind[]).map((kind) => (
          <Button key={kind} onClick={() => setEditing(kind)} variant="outline">
            <Braces aria-hidden className="size-4" />
            {FILES[kind].label}
          </Button>
        ))}
      </div>

      {editing !== undefined && (
        <JsonDialog
          description={FILES[editing].description}
          onClose={() => setEditing(undefined)}
          target={{ kind: editing }}
          title={FILES[editing].title}
        />
      )}
    </div>
  );
}
