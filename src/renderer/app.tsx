import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pause, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { errorMessage } from '@/lib/error';
import { THEME_CHOICES } from '@/lib/theme';
import { Dashboard } from './features/dashboard/dashboard.tsx';
import { Editor } from './features/editor/editor.tsx';
import { History } from './features/history/history.tsx';
import { PipelineList } from './features/pipeline-list.tsx';
import { Settings, type SettingsTab } from './features/settings.tsx';
import { AgentWidget } from './features/agent/agent-widget.tsx';
import { AppSidebar } from './features/shell/app-sidebar.tsx';
import { IntroDialog } from './features/shell/intro-dialog.tsx';
import { SearchDialog } from './features/shell/search-dialog.tsx';
import { ShortcutDialog, useHelpHotkey } from './features/shell/shortcut-dialog.tsx';
import type { View } from './features/shell/views.ts';
import { refresh, useSnapshot } from './store.ts';

export function App() {
  const snapshot = useSnapshot();
  const [view, setView] = useState<View>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [historyPipelineId, setHistoryPipelineId] = useState<string>();
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [isAgentOpen, setAgentOpen] = useState(false);
  const [settingsRequest, setSettingsRequest] = useState<{ tab: SettingsTab; count: number }>({
    tab: 'general',
    count: 0,
  });
  const [isIntroDismissed, setIntroDismissed] = useState(false);
  const isDirty = useRef(false);

  const toggleHelp = useCallback(() => setHelpOpen((current) => !current), []);

  useHelpHotkey(toggleHelp);

  if (view === undefined && snapshot !== undefined) {
    setView(snapshot.preferences.startView);
  }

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

  const isFirstRun =
    snapshot !== undefined && !snapshot.preferences.introSeen && snapshot.pipelines.length === 0;

  const isIntroOpen = isFirstRun && !isIntroDismissed;

  function closeIntro(): void {
    setIntroDismissed(true);
    run(() => window.tagIn.changePreferences({ introSeen: true }));
  }

  function openAgentSettings(): void {
    if (!leaveEditor()) {
      return;
    }

    setSettingsRequest((current) => ({ tab: 'agent', count: current.count + 1 }));
    setView('settings');
  }

  function openSettingsFromIntro(): void {
    closeIntro();
    open('settings');
  }

  const theme = snapshot?.preferences.theme ?? 'system';
  const themeIndex = THEME_CHOICES.findIndex((choice) => choice.mode === theme);
  const themeButton = THEME_CHOICES[themeIndex];
  const nextTheme = THEME_CHOICES[(themeIndex + 1) % THEME_CHOICES.length];

  return (
    <SidebarProvider>
      <AppSidebar onOpen={open} run={run} snapshot={snapshot} view={view ?? 'dashboard'} />

      <SidebarInset>
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator className="mx-1 h-4 self-center!" orientation="vertical" />
            <SearchDialog onEdit={edit} onOpenView={open} pipelines={snapshot?.pipelines ?? []} />
          </div>
          <div className="flex items-center gap-1">
            <Button
              aria-expanded={isAgentOpen}
              onClick={() => setAgentOpen(!isAgentOpen)}
              size="sm"
              variant="outline"
            >
              <Sparkles aria-hidden />
              AI
            </Button>
            <Button
              aria-label="단축키 안내"
              onClick={() => setHelpOpen(true)}
              size="icon-sm"
              title="단축키 안내"
              variant="ghost"
            >
              <Keyboard aria-hidden />
            </Button>
            <Button
              aria-label={`${themeButton.label}, 눌러서 바꾸기`}
              onClick={() => run(() => window.tagIn.changePreferences({ theme: nextTheme.mode }))}
              size="icon-sm"
              title={themeButton.label}
              variant="ghost"
            >
              <themeButton.Icon aria-hidden />
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {error !== undefined && (
            <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
              {error}
            </p>
          )}

          {snapshot?.settingsError !== undefined && (
            <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
              설정 파일을 읽지 못했습니다. 설정 화면의 "데이터와 정보" 탭에서 설정 파일을 직접 고쳐
              주세요. ({snapshot.settingsError})
            </p>
          )}

          {snapshot?.preferencesError !== undefined && (
            <p role="alert" className="border-b border-border px-4 py-2 text-destructive">
              화면 설정 파일을 읽지 못해 기본값을 씁니다. 파일을 고치고 앱을 다시 켜 주세요. (
              {snapshot.preferencesError})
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
              pipelines={snapshot.pipelines}
              run={run}
              summary={snapshot.pipelines.find((pipeline) => pipeline.id === editing)}
            />
          )}

          {snapshot !== undefined && view === 'history' && (
            <History snapshot={snapshot} run={run} initialPipelineId={historyPipelineId} />
          )}

          {snapshot !== undefined && view === 'settings' && (
            <Settings
              initialTab={settingsRequest.tab}
              key={settingsRequest.count}
              run={run}
              snapshot={snapshot}
            />
          )}
        </div>
      </SidebarInset>

      <ShortcutDialog onOpenChange={setHelpOpen} open={isHelpOpen} />
      <IntroDialog onClose={closeIntro} onOpenSettings={openSettingsFromIntro} open={isIntroOpen} />
      <AgentWidget
        isOpen={isAgentOpen}
        onOpenChange={setAgentOpen}
        onOpenSettings={openAgentSettings}
      />
    </SidebarProvider>
  );
}
