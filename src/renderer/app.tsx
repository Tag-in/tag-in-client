import { useCallback, useEffect, useRef, useState } from 'react';
import { Monitor, Moon, Pause, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { errorMessage } from '@/lib/error';
import { useTheme, type Theme } from '@/lib/theme';
import { Dashboard } from './features/dashboard/dashboard.tsx';
import { Editor } from './features/editor/editor.tsx';
import { History } from './features/history/history.tsx';
import { PipelineList } from './features/pipeline-list.tsx';
import { Settings } from './features/settings.tsx';
import { AppSidebar } from './features/shell/app-sidebar.tsx';
import { SearchDialog } from './features/shell/search-dialog.tsx';
import type { View } from './features/shell/views.ts';
import { refresh, useSnapshot } from './store.ts';

const THEME_BUTTONS: Record<Theme, { label: string; Icon: typeof Sun }> = {
  light: { label: '밝은 테마', Icon: Sun },
  dark: { label: '어두운 테마', Icon: Moon },
  system: { label: '시스템 테마', Icon: Monitor },
};

export function App() {
  const snapshot = useSnapshot();
  const [view, setView] = useState<View>('dashboard');
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [historyPipelineId, setHistoryPipelineId] = useState<string>();
  const isDirty = useRef(false);
  const { theme, cycle } = useTheme();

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

  function edit(id: string): void {
    if (!leaveEditor()) {
      return;
    }

    setView('pipelines');
    setEditing(id);
  }

  const themeButton = THEME_BUTTONS[theme];

  return (
    <SidebarProvider>
      <AppSidebar onOpen={open} run={run} snapshot={snapshot} view={view} />

      <SidebarInset>
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator className="mx-1 h-4 self-center!" orientation="vertical" />
            <SearchDialog onEdit={edit} onOpenView={open} pipelines={snapshot?.pipelines ?? []} />
          </div>
          <Button
            aria-label={`${themeButton.label}, 눌러서 바꾸기`}
            onClick={cycle}
            size="icon-sm"
            title={themeButton.label}
            variant="ghost"
          >
            <themeButton.Icon aria-hidden />
          </Button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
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

          {snapshot !== undefined && view === 'dashboard' && (
            <Dashboard onEdit={edit} onOpen={open} run={run} snapshot={snapshot} />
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
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
