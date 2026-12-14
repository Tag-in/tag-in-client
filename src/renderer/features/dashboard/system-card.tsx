import { useEffect, useState } from 'react';
import type { AppInfo, Snapshot } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { View } from '../shell/views.ts';

interface Props {
  snapshot: Snapshot;
  onOpen: (view: View) => void;
}

export function SystemCard({ snapshot, onOpen }: Props) {
  const [info, setInfo] = useState<AppInfo>();

  useEffect(() => {
    window.tagIn.appInfo().then(setInfo, console.error);
  }, []);

  const facts = [
    { label: '허용 폴더', value: `${snapshot.allowedFolders.length}개` },
    { label: '등록 프로그램', value: `${snapshot.programs.length}개` },
    { label: 'Electron', value: info?.electronVersion },
    { label: 'Node.js', value: info?.nodeVersion },
    { label: 'SQLite', value: info?.sqliteVersion },
  ];

  return (
    <Card className="shadow-xs">
      <CardHeader>
        <CardTitle className="leading-none">환경</CardTitle>
        <CardDescription>처리 범위와 버전</CardDescription>
        <CardAction>
          <Button onClick={() => onOpen('settings')} size="sm" variant="outline">
            설정 열기
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 @3xl/main:grid-cols-5">
          {facts.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{value ?? '–'}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
