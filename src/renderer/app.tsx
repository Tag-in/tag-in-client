import { useCallback, useEffect, useState } from 'react';
import { ListChecks, Settings as SettingsIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error';
import { PipelineList } from './features/pipeline-list.tsx';
import { Settings } from './features/settings.tsx';
import { refresh, useSnapshot } from './store.ts';

const VIEWS = [
  { id: 'pipelines', label: '파이프라인', Icon: ListChecks },
  { id: 'settings', label: '설정', Icon: SettingsIcon },
] as const;

type View = (typeof VIEWS)[number]['id'];

export function App() {
  const snapshot = useSnapshot();
  const [view, setView] = useState<View>('pipelines');
  const [error, setError] = useState<string>();

  const run = useCallback((command: () => Promise<void>) => {
    setError(undefined);
    command().catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  useEffect(() => run(refresh), [run]);

  function open(next: View): void {
    setView(next);
    run(refresh);
  }

  return (
    <div className="flex min-h-screen">
      <nav className="flex w-40 shrink-0 flex-col gap-1 border-r border-border p-2">
        {VIEWS.map(({ id, label, Icon }) => (
          <Button
            key={id}
            aria-current={view === id ? 'page' : undefined}
            className="justify-start px-3"
            onClick={() => open(id)}
            variant={view === id ? 'secondary' : 'ghost'}
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </Button>
        ))}
      </nav>

      <main className="flex min-w-0 flex-1 flex-col gap-4 p-6">
        {error !== undefined && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}

        {snapshot?.settingsError !== undefined && (
          <p role="alert" className="text-destructive">
            설정 파일을 읽지 못했습니다. 파일을 고치고 앱을 다시 켜 주세요. (
            {snapshot.settingsError})
          </p>
        )}

        {snapshot === undefined && error === undefined && (
          <p className="text-muted-foreground">불러오는 중</p>
        )}

        {snapshot === undefined && error !== undefined && (
          <Button className="self-start" onClick={() => run(refresh)}>
            다시 불러오기
          </Button>
        )}

        {snapshot !== undefined && view === 'pipelines' && (
          <PipelineList snapshot={snapshot} run={run} />
        )}

        {snapshot !== undefined && view === 'settings' && (
          <Settings snapshot={snapshot} run={run} />
        )}
      </main>
    </div>
  );
}
