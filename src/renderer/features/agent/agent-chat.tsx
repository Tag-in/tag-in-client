import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AlertCircle, ArrowUp, Check, Loader2, MessageSquare, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { providerOf, type AgentEntry, type AgentState } from '../../../shared/agent/index.ts';

const SUGGESTIONS = [
  '다운로드 폴더를 파일 종류별로 정리하는 파이프라인 만들어 줘',
  '켜져 있는 파이프라인 알려 줘',
  '최근에 실패한 실행의 원인 알려 줘',
  '어두운 테마로 바꿔 줘',
];

interface Props {
  state: AgentState;
  onConnect: () => void;
}

function EntryView({ entry }: { entry: AgentEntry }) {
  if (entry.kind === 'user') {
    return (
      <p className="ml-10 self-end rounded-2xl rounded-br-sm bg-primary px-3 py-2 whitespace-pre-wrap text-primary-foreground">
        {entry.text}
      </p>
    );
  }

  if (entry.kind === 'assistant') {
    return (
      <p className="mr-10 self-start rounded-2xl rounded-bl-sm bg-muted px-3 py-2 whitespace-pre-wrap">
        {entry.text}
      </p>
    );
  }

  if (entry.kind === 'tool') {
    const Icon = entry.isError ? AlertCircle : Check;

    return (
      <p
        className={cn(
          'flex items-center gap-1.5 self-start px-1 text-xs',
          entry.isError ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        <Wrench aria-hidden className="size-3 shrink-0" />
        {entry.label}
        <Icon aria-hidden className="size-3 shrink-0" />
        <span className="sr-only">{entry.isError ? '실패' : '완료'}</span>
      </p>
    );
  }

  return (
    <p
      role="alert"
      className="flex items-start gap-1.5 self-start rounded-lg bg-destructive/10 px-3 py-2 text-destructive"
    >
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="whitespace-pre-wrap">{entry.text}</span>
    </p>
  );
}

export function AgentChat({ state, onConnect }: Props) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { settings, entries, busy } = state;
  const canSend = settings !== undefined && !busy;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [entries.length, busy]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function send(text: string): void {
    const trimmed = text.trim();

    if (trimmed === '' || !canSend) {
      return;
    }

    setDraft('');
    setError(undefined);
    window.tagIn.sendToAgent(trimmed).catch((reason: unknown) => setError(errorMessage(reason)));
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    send(draft);
  }

  const providerLabel = settings === undefined ? undefined : providerOf(settings.provider).label;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        <div className="flex flex-col items-center gap-2 pb-2 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <MessageSquare aria-hidden className="size-5" />
          </span>
          <p className="text-base font-medium">무엇을 도와드릴까요?</p>
          <p className="text-muted-foreground">
            파이프라인 만들기와 고치기, 켜고 끄기, 실행 기록 확인, 화면 설정을 대신 해 드립니다.
          </p>

          {providerLabel !== undefined && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden className="size-2 rounded-full bg-success" />
              {providerLabel}에 연결됨
            </p>
          )}

          {settings === undefined && (
            <Button onClick={onConnect} size="sm" variant="outline">
              AI 연결하기
            </Button>
          )}
        </div>

        {entries.map((entry, index) => (
          <EntryView entry={entry} key={index} />
        ))}

        {busy && (
          <p role="status" className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
            <Loader2 aria-hidden className="size-3 motion-safe:animate-spin" />
            작업 중
          </p>
        )}

        {entries.length === 0 && settings !== undefined && (
          <div className="mt-auto flex flex-col items-end gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <Button
                className="h-auto rounded-full px-3 py-1.5 text-left whitespace-normal"
                key={suggestion}
                onClick={() => send(suggestion)}
                variant="outline"
              >
                {suggestion}
              </Button>
            ))}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {error !== undefined && (
        <p role="alert" className="px-4 pb-2 text-destructive">
          {error}
        </p>
      )}

      <form
        className="m-3 mt-0 flex items-end gap-2 rounded-xl border border-input px-3 py-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        <label className="sr-only" htmlFor="agent-message">
          AI에게 보낼 메시지
        </label>
        <textarea
          className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-1.5 outline-none placeholder:text-muted-foreground disabled:opacity-50"
          disabled={settings === undefined}
          id="agent-message"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKey}
          placeholder={settings === undefined ? '먼저 AI를 연결해 주세요' : '메시지 입력'}
          ref={inputRef}
          rows={1}
          value={draft}
        />
        <Button
          aria-label="보내기"
          className="rounded-full"
          disabled={!canSend || draft.trim() === ''}
          size="icon-sm"
          type="submit"
        >
          <ArrowUp aria-hidden />
        </Button>
      </form>
    </div>
  );
}
