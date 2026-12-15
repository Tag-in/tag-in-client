import { useEffect, useState, type ReactNode } from 'react';
import { MessageSquare, Settings2, Sparkles, SquarePen, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { errorMessage } from '@/lib/error';
import { providerOf } from '../../../shared/agent/index.ts';
import { AgentChat } from './agent-chat.tsx';
import { refreshAgent, useAgentState } from './agent-store.ts';

interface Props {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onOpenSettings: () => void;
}

interface HeaderButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}

function HeaderButton({ label, onClick, disabled, children }: HeaderButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          size="icon-sm"
          variant="ghost"
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function AgentWidget({ isOpen, onOpenChange, onOpenSettings }: Props) {
  const state = useAgentState();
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
        onOpenChange(false);
      }
    }

    window.addEventListener('keydown', closeOnEscape);

    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen, onOpenChange]);

  function reset(): void {
    window.tagIn.resetAgent().catch((reason: unknown) => setError(errorMessage(reason)));
  }

  function openSettings(): void {
    onOpenChange(false);
    onOpenSettings();
  }

  const isBusy = state?.busy === true;
  const hasEntries = (state?.entries.length ?? 0) > 0;
  const hasOwnKey = state?.settings.hasKey === true;
  const providerLabel = hasOwnKey ? providerOf(state.settings.provider).label : undefined;

  return (
    <TooltipProvider>
      {isOpen && (
        <section
          aria-label="AI 도우미"
          className="fixed right-4 bottom-20 z-40 flex h-[min(40rem,calc(100vh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl motion-safe:duration-200 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
          id="agent-panel"
        >
          <header className="flex items-center gap-2 border-b px-3 py-2">
            <Sparkles aria-hidden className="size-4 shrink-0" />
            <h2 className="font-semibold">AI 도우미</h2>
            {providerLabel !== undefined && (
              <Badge className="min-w-0" variant="secondary">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />
                <span className="truncate">{providerLabel}</span>
              </Badge>
            )}
            <div className="ml-auto flex shrink-0 items-center">
              <HeaderButton disabled={isBusy || !hasEntries} label="새 대화" onClick={reset}>
                <SquarePen aria-hidden />
              </HeaderButton>
              <HeaderButton label="AI 연결 설정" onClick={openSettings}>
                <Settings2 aria-hidden />
              </HeaderButton>
              <HeaderButton label="닫기 (Esc)" onClick={() => onOpenChange(false)}>
                <X aria-hidden />
              </HeaderButton>
            </div>
          </header>

          {error !== undefined && (
            <p role="alert" className="border-b px-4 py-2 text-destructive">
              {error}
            </p>
          )}

          {state === undefined && error === undefined && (
            <p className="p-4 text-muted-foreground">불러오는 중</p>
          )}

          {state !== undefined && <AgentChat onOpenSettings={openSettings} state={state} />}
        </section>
      )}

      <Button
        aria-controls="agent-panel"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'AI 도우미 닫기' : 'AI 도우미 열기'}
        className="fixed right-4 bottom-4 z-40 size-12 rounded-full shadow-lg [&_svg:not([class*='size-'])]:size-5"
        onClick={() => onOpenChange(!isOpen)}
        title="AI 도우미"
      >
        {isOpen ? <X aria-hidden /> : <MessageSquare aria-hidden />}
        {!isOpen && isBusy && (
          <span aria-hidden className="absolute top-1 right-1 size-2.5 rounded-full bg-info" />
        )}
      </Button>
    </TooltipProvider>
  );
}
