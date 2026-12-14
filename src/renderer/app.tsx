import { useCallback, useEffect, useRef, useState } from 'react';
import {
  History as HistoryIcon,
  ListChecks,
  Pause,
  Settings as SettingsIcon,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sidebar, SidebarGroup, SidebarItem } from '@/components/ui/sidebar';
import { errorMessage } from '@/lib/error';
import { Editor } from './features/editor/editor.tsx';
import { History } from './features/history/history.tsx';
import { PipelineList } from './features/pipeline-list.tsx';
import { Settings } from './features/settings.tsx';
import { refresh, useSnapshot } from './store.ts';

type View = 'pipelines' | 'history' | 'settings';

interface Group {
  label: string;
  views: { id: View; label: string; Icon: LucideIcon }[];
}

const GROUPS: Group[] = [
  {
    label: '작업',
    views: [
      { id: 'pipelines', label: '파이프라인', Icon: ListChecks },
      { id: 'history', label: '실행 기록', Icon: HistoryIcon },
    ],
  },
  { label: '관리', views: [{ id: 'settings', label: '설정', Icon: SettingsIcon }] },
];

const VIEWS = GROUPS.flatMap((group) => group.views);

export function App() {
  const snapshot = useSnapshot();
  const [view, setView] = useState<View>('pipelines');
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [historyPipelineId, setHistoryPipelineId] = useState<string>();
  const isDirty = useRef(false);

  const run = useCallback((command: () => Promise<void>) => {
    setError(undefined);
    command().catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  useEffect(() => run(refresh), [run]);

  useEffect(() => {
    function refuseDrop(event: DragEvent) {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) {
        return;
      }

      event.preventDefault();
      event.dataTransfer.dropEffect = 'none';
    }

    window.addEventListener('dragover', refuseDrop);
    window.addEventListener('drop', refuseDrop);

    return () => {
      window.removeEventListener('dragover', refuseDrop);
      window.removeEventListener('drop', refuseDrop);
    };
  }, []);

  const markDirty = useCallback((next: boolean) => {
    isDirty.current = next;
  }, []);

  function leaveEditor(): boolean {
    if (isDirty.current && !window.confirm('저장하지 않은 변경이 있습니다. 버릴까요?')) {
      return false;
    }

    isDirty.current = false;
    setEditing(undefined);

    return true;
  }

  function open(next: View, pipelineId?: string): void {
    if (!leaveEditor()) {
      return;
    }

    setHistoryPipelineId(pipelineId);
    setView(next);
    run(refresh);
  }

  const title = VIEWS.find(({ id }) => id === view)?.label;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4">
        <span>Tag-in</span>
        <span aria-hidden className="text-muted-foreground">
          /
        </span>
        <span className="text-muted-foreground">{title}</span>
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar>
          {GROUPS.map((group) => (
            <SidebarGroup key={group.label} label={group.label}>
              {group.views.map(({ id, label, Icon }) => (
                <SidebarItem
                  key={id}
                  aria-current={view === id ? 'page' : undefined}
                  onClick={() => open(id)}
                >
                  <Icon aria-hidden />
                  {label}
                </SidebarItem>
              ))}
            </SidebarGroup>
          ))}
        </Sidebar>

        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          {error !== undefined && (
            <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
              {error}
            </p>
          )}

          {snapshot?.settingsError !== undefined && (
            <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
              설정 파일을 읽지 못했습니다. 파일을 고치고 앱을 다시 켜 주세요. (
              {snapshot.settingsError})
            </p>
          )}

          {snapshot?.monitorError !== undefined && (
            <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
              작업 로그를 열지 못해 파일을 처리하지 않습니다. ({snapshot.monitorError})
            </p>
          )}

          {snapshot?.paused === true && (
            <p
              role="status"
              className="flex items-center gap-2 border-b border-border px-4 py-2 text-warning"
            >
              <Pause aria-hidden className="size-4 shrink-0" />
              감시 일시정지 중입니다. 트레이 메뉴에서 다시 시작해 주세요.
            </p>
          )}

          {snapshot === undefined && error === undefined && (
            <p className="p-4 text-muted-foreground">불러오는 중</p>
          )}

          {snapshot === undefined && error !== undefined && (
            <Button className="m-4 self-start" onClick={() => run(refresh)}>
              다시 불러오기
            </Button>
          )}

          {snapshot !== undefined && view === 'pipelines' && editing === undefined && (
            <PipelineList
              snapshot={snapshot}
              run={run}
              onEdit={setEditing}
              onShowHistory={(pipelineId) => open('history', pipelineId)}
            />
          )}

          {snapshot !== undefined && view === 'pipelines' && editing !== undefined && (
            <Editor
              id={editing}
              onClose={leaveEditor}
              onDirty={markDirty}
              programs={snapshot.programs}
              run={run}
              summary={snapshot.pipelines.find((pipeline) => pipeline.id === editing)}
            />
          )}

          {snapshot !== undefined && view === 'history' && (
            <History snapshot={snapshot} run={run} initialPipelineId={historyPipelineId} />
          )}

          {snapshot !== undefined && view === 'settings' && (
            <Settings snapshot={snapshot} run={run} />
          )}
        </main>
      </div>
    </div>
  );
}
