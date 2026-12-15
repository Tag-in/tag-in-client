import { useEffect, useState } from 'react';
import { MessageSquare, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { AgentChat } from './agent-chat.tsx';
import { AgentConnect } from './agent-connect.tsx';
import { refreshAgent, useAgentState } from './agent-store.ts';

type Tab = 'chat' | 'connect';

const TABS: { id: Tab; label: string }[] = [
  { id: 'chat', label: '대화' },
  { id: 'connect', label: 'AI 연결' },
];

export function AgentWidget() {
  const state = useAgentState();
  const [isOpen, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('chat');
  const [error, setError] = useState<string>();

  useEffect(() => {
    refreshAgent().catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setOpen(false);
      }
    }

    window.addEventListener('keydown', closeOnEscape);

    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  function reset(): void {
    window.tagIn.resetAgent().catch((reason: unknown) => setError(errorMessage(reason)));
  }

  const isBusy = state?.busy === true;
  const hasEntries = (state?.entries.length ?? 0) > 0;

  return (
    <>
      {isOpen && (
        <section
          aria-label="AI 도우미"
          className="fixed right-4 bottom-20 z-40 flex h-[min(40rem,calc(100vh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl motion-safe:duration-200 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
          id="agent-panel"
        >
          <header className="flex items-center gap-2 border-b px-3 py-2.5">
            <div
              role="tablist"
              aria-label="AI 도우미 화면"
              className="flex flex-1 gap-1 rounded-full bg-muted p-1"
            >
              {TABS.map((item) => (
                <button
                  aria-selected={tab === item.id}
                  className={cn(
                    'flex-1 rounded-full px-3 py-1 text-sm font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                    tab === item.id && 'bg-background text-foreground shadow-sm',
                  )}
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  role="tab"
                  type="button"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Button
              aria-label="새 대화"
              disabled={isBusy || !hasEntries}
              onClick={reset}
              size="icon-sm"
              title="새 대화"
              variant="ghost"
            >
              <RotateCcw aria-hidden />
            </Button>
          </header>

          {error !== undefined && (
            <p role="alert" className="border-b px-4 py-2 text-destructive">
              {error}
            </p>
          )}

          {state === undefined && error === undefined && (
            <p className="p-4 text-muted-foreground">불러오는 중</p>
          )}

          {state !== undefined && tab === 'chat' && (
            <AgentChat onConnect={() => setTab('connect')} state={state} />
          )}

          {state !== undefined && tab === 'connect' && (
            <AgentConnect
              disabled={isBusy}
              onSaved={() => setTab('chat')}
              settings={state.settings}
            />
          )}
        </section>
      )}

      <Button
        aria-controls="agent-panel"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'AI 도우미 닫기' : 'AI 도우미 열기'}
        className="fixed right-4 bottom-4 z-40 size-12 rounded-full shadow-lg [&_svg:not([class*='size-'])]:size-5"
        onClick={() => setOpen(!isOpen)}
        title="AI 도우미"
      >
        {isOpen ? <X aria-hidden /> : <MessageSquare aria-hidden />}
        {!isOpen && isBusy && (
          <span aria-hidden className="absolute top-1 right-1 size-2.5 rounded-full bg-info" />
        )}
      </Button>
    </>
  );
}
