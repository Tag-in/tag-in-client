import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  CircleAlert,
  Loader2,
  Sparkles,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Kbd } from '@/components/ui/kbd';
import { errorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import type { AgentEntry, AgentState, ToolStatus } from '../../../shared/agent/index.ts';

const SUGGESTIONS = [
  '다운로드 폴더를 파일 종류별로 정리하는 파이프라인 만들어 줘',
  '켜져 있는 파이프라인 알려 줘',
  '최근에 실패한 실행의 원인 알려 줘',
];

type ToolEntry = Extract<AgentEntry, { kind: 'tool' }>;

type Block = { kind: 'tools'; tools: ToolEntry[] } | Exclude<AgentEntry, { kind: 'tool' }>;

const STATUS_LABEL: Record<ToolStatus, string> = {
  running: '실행 중',
  done: '완료',
  error: '실패',
};

const STATUS_CLASS: Record<ToolStatus, string> = {
  running: 'text-info',
  done: 'text-success',
  error: 'text-destructive',
};

interface Props {
  state: AgentState;
  onOpenSettings: () => void;
}

function toBlocks(entries: readonly AgentEntry[]): Block[] {
  const blocks: Block[] = [];

  for (const entry of entries) {
    const last = blocks.at(-1);

    if (entry.kind !== 'tool') {
      blocks.push(entry);
    } else if (last?.kind === 'tools') {
      last.tools.push(entry);
    } else {
      blocks.push({ kind: 'tools', tools: [entry] });
    }
  }

  return blocks;
}

function StatusIcon({ status }: { status: ToolStatus }) {
  if (status === 'running') {
    return <Loader2 aria-hidden className="size-3.5 motion-safe:animate-spin" />;
  }

  if (status === 'error') {
    return <CircleAlert aria-hidden className="size-3.5" />;
  }

  return <Check aria-hidden className="size-3.5" />;
}

function ToolGroup({ tools, isLatest }: { tools: ToolEntry[]; isLatest: boolean }) {
  const isRunning = tools.some((tool) => tool.status === 'running');
  const failed = tools.filter((tool) => tool.status === 'error').length;
  const [isOpen, setOpen] = useState(isLatest);
  let summary = `도구 ${tools.length}개 사용`;
  let summaryStatus: ToolStatus = 'done';

  if (isRunning) {
    summary = `도구 ${tools.length}개 사용 중`;
    summaryStatus = 'running';
  } else if (failed > 0) {
    summary = `도구 ${tools.length}개 사용 · ${failed}개 실패`;
    summaryStatus = 'error';
  }

  return (
    <Collapsible className="rounded-lg border border-border" onOpenChange={setOpen} open={isOpen}>
      <CollapsibleTrigger className="group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
        <span className={STATUS_CLASS[summaryStatus]}>
          <StatusIcon status={summaryStatus} />
        </span>
        <span className="flex-1">{summary}</span>
        <ChevronRight
          aria-hidden
          className="size-4 text-muted-foreground group-data-[state=open]:rotate-90 motion-safe:transition-transform"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="flex flex-col gap-1 border-t border-border px-3 py-2">
          {tools.map((tool) => (
            <li className="flex items-center gap-2" key={tool.id}>
              <Wrench aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{tool.label}</span>
              <span className={cn('flex items-center gap-1 text-xs', STATUS_CLASS[tool.status])}>
                <StatusIcon status={tool.status} />
                {STATUS_LABEL[tool.status]}
              </span>
            </li>
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function AgentChat({ state, onOpenSettings }: Props) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { entries, busy } = state;
  const blocks = toBlocks(entries);
  const lastUser = entries.findLast((entry) => entry.kind === 'user');
  const isToolRunning = entries.some(
    (entry) => entry.kind === 'tool' && entry.status === 'running',
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [entries, busy]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function send(text: string): void {
    const trimmed = text.trim();

    if (trimmed === '' || busy) {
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

  function renderBlock(block: Block, index: number) {
    const isLatest = index === blocks.length - 1;

    if (block.kind === 'tools') {
      return <ToolGroup isLatest={isLatest} key={block.tools[0].id} tools={block.tools} />;
    }

    if (block.kind === 'user') {
      return (
        <p
          className="ml-8 self-end rounded-2xl rounded-br-sm bg-muted px-3 py-2 whitespace-pre-wrap"
          key={index}
        >
          {block.text}
        </p>
      );
    }

    if (block.kind === 'assistant') {
      return (
        <div className="flex items-start gap-2.5" key={index}>
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-card">
            <Sparkles aria-hidden className="size-3.5" />
          </span>
          <p className="min-w-0 pt-0.5 break-words whitespace-pre-wrap">{block.text}</p>
        </div>
      );
    }

    return (
      <div
        className="flex items-start gap-2.5 rounded-lg border border-destructive/40 px-3 py-2.5"
        key={index}
        role="alert"
      >
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="break-words whitespace-pre-wrap">{block.text}</p>
          <div className="flex flex-wrap gap-2">
            {lastUser !== undefined && isLatest && (
              <Button
                disabled={busy}
                onClick={() => send(lastUser.text)}
                size="sm"
                variant="outline"
              >
                다시 보내기
              </Button>
            )}
            <Button onClick={onOpenSettings} size="sm" variant="ghost">
              AI 연결 설정
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        {entries.length === 0 && (
          <Empty className="my-auto gap-4 p-2">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Sparkles aria-hidden />
              </EmptyMedia>
              <EmptyTitle>무엇을 도와드릴까요?</EmptyTitle>
              <EmptyDescription>
                파이프라인을 만들고 고치고, 켜고 끄고, 실행 기록을 확인해 드립니다. 파일을 바꾸는
                일은 먼저 확인을 받습니다.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="max-w-none gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <Button
                  className="h-auto w-full justify-start py-2 text-left font-normal whitespace-normal"
                  key={suggestion}
                  onClick={() => send(suggestion)}
                  variant="outline"
                >
                  {suggestion}
                </Button>
              ))}
            </EmptyContent>
          </Empty>
        )}

        {blocks.map(renderBlock)}

        {busy && !isToolRunning && (
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
            생각하는 중
          </p>
        )}

        <div ref={endRef} />
      </div>

      {error !== undefined && (
        <p role="alert" className="px-4 pb-2 text-destructive">
          {error}
        </p>
      )}

      <form
        className="mx-3 mb-3 flex flex-col gap-1 rounded-xl border border-input px-3 pt-2 pb-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        <label className="sr-only" htmlFor="agent-message">
          AI에게 보낼 메시지
        </label>
        <textarea
          className="max-h-32 min-h-10 resize-none bg-transparent outline-none placeholder:text-muted-foreground"
          id="agent-message"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKey}
          placeholder="무엇을 할까요? 예: 사진 폴더를 날짜별로 정리해 줘"
          ref={inputRef}
          rows={2}
          value={draft}
        />
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Kbd>Enter</Kbd> 보내기 · <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> 줄바꿈
          </span>
          <Button
            aria-label="보내기"
            className="ml-auto rounded-full"
            disabled={busy || draft.trim() === ''}
            size="icon-sm"
            type="submit"
          >
            <ArrowUp aria-hidden />
          </Button>
        </div>
      </form>
    </div>
  );
}
