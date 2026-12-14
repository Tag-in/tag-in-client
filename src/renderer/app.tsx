import { useCallback, useEffect, useState } from 'react';
import type { AppInfo } from '../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';

export function App() {
  const [info, setInfo] = useState<AppInfo>();
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    const request = window.tagIn.appInfo();

    request.then(
      (received) => {
        setInfo(received);
        setError(undefined);
      },
      (reason: unknown) => setError(String(reason)),
    );
  }, []);

  useEffect(load, [load]);

  return (
    <main className="flex flex-col items-start gap-4 p-6">
      <h1 className="text-xl font-semibold">로컬 파일 처리기</h1>

      {error !== undefined && (
        <p role="alert" className="text-destructive">
          앱 정보를 읽지 못했습니다. 다시 확인을 눌러 주세요. ({error})
        </p>
      )}

      {info === undefined && error === undefined && (
        <p className="text-muted-foreground">불러오는 중</p>
      )}

      {info !== undefined && (
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">운영체제</dt>
          <dd>{info.platform}</dd>
          <dt className="text-muted-foreground">Electron</dt>
          <dd>{info.electronVersion}</dd>
          <dt className="text-muted-foreground">Node.js</dt>
          <dd>{info.nodeVersion}</dd>
          <dt className="text-muted-foreground">SQLite</dt>
          <dd data-testid="sqlite-version">{info.sqliteVersion}</dd>
        </dl>
      )}

      <Button onClick={load}>다시 확인</Button>
    </main>
  );
}
