import { useEffect, useRef, useState } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { ArrowLeft, PanelRight, Play, Plus, Save, TriangleAlert } from 'lucide-react';
import type { PipelineSummary, PreviewResult } from '../../../shared/ipc/index.ts';
import { NODE_TYPES, parsePipeline, type Pipeline } from '../../../shared/pipeline/index.ts';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/error';
import { Canvas } from './canvas.tsx';
import { addNode } from './draft.ts';
import type { StepNode } from './flow-node.tsx';
import { NODE_ICONS } from './node-style.ts';
import { OptionPanel } from './option-panel.tsx';
import { PreviewPanel } from './preview-panel.tsx';

const NARROW_WIDTH = 900;

interface Props {
  id: string;
  summary?: PipelineSummary;
  run: (command: () => Promise<void>) => void;
  onClose: () => void;
  onDirty: (isDirty: boolean) => void;
}

function problemOf(pipeline: Pipeline): string | undefined {
  if (pipeline.name.trim() === '') {
    return '파이프라인 이름을 입력해 주세요';
  }

  try {
    parsePipeline(pipeline);

    return undefined;
  } catch (error) {
    return errorMessage(error);
  }
}

export function Editor({ id, summary, run, onClose, onDirty }: Props) {
  const [saved, setSaved] = useState<Pipeline>();
  const [draft, setDraft] = useState<Pipeline>();
  const [selected, setSelected] = useState<string>();
  const [refusal, setRefusal] = useState<string>();
  const [preview, setPreview] = useState<PreviewResult>();
  const [isPanelOpen, setPanelOpen] = useState(window.innerWidth >= NARROW_WIDTH);
  const flow = useRef<ReactFlowInstance<StepNode>>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(saved);

  useEffect(() => {
    run(async () => {
      const pipeline = await window.tagIn.readPipeline(id);

      setSaved(pipeline);
      setDraft(pipeline);
    });
  }, [id, run]);

  useEffect(() => {
    const narrow = window.matchMedia(`(width < ${NARROW_WIDTH}px)`);
    const follow = (event: MediaQueryListEvent) => setPanelOpen(!event.matches);

    narrow.addEventListener('change', follow);

    return () => narrow.removeEventListener('change', follow);
  }, []);

  useEffect(() => {
    onDirty(isDirty);

    if (!isDirty) {
      return;
    }

    const block = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener('beforeunload', block);

    return () => window.removeEventListener('beforeunload', block);
  }, [isDirty, onDirty]);

  if (draft === undefined) {
    return (
      <div className="flex flex-col items-start gap-2 p-4">
        <p className="text-muted-foreground">불러오는 중</p>
        <Button onClick={onClose} variant="outline">
          목록으로
        </Button>
      </div>
    );
  }

  const problem = problemOf(draft);

  function change(update: (current: Pipeline) => Pipeline): void {
    setRefusal(undefined);
    setPreview(undefined);
    setDraft((current) => update(current!));
  }

  function add(type: string): void {
    const added = addNode(draft!, type, selected);

    change(() => added.pipeline);
    setSelected(added.id);
    requestAnimationFrame(() => flow.current?.fitView({ maxZoom: 1 }));
  }

  function save(): void {
    const sent = { ...draft!, name: draft!.name.trim() };

    setDraft(sent);
    run(async () => {
      await window.tagIn.savePipeline(sent);
      setSaved(sent);
    });
  }

  return (
    <section className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={
          <Input
            aria-invalid={draft.name.trim() === ''}
            aria-label="파이프라인 이름"
            className="-ml-2.5 w-72 max-w-full border-transparent text-lg aria-invalid:border-input hover:border-input focus-visible:border-input"
            maxLength={100}
            onChange={(event) => {
              const name = event.target.value;

              change((current) => ({ ...current, name }));
            }}
            placeholder="파이프라인 이름"
            value={draft.name}
          />
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onClose} variant="ghost">
            <ArrowLeft aria-hidden className="size-4" />
            목록
          </Button>
          <Button
            aria-label="옵션 패널"
            aria-pressed={isPanelOpen}
            className="w-8 px-0"
            onClick={() => setPanelOpen(!isPanelOpen)}
            variant="ghost"
          >
            <PanelRight aria-hidden className="size-4" />
          </Button>
          <Button
            disabled={problem !== undefined}
            onClick={() => run(async () => setPreview(await window.tagIn.previewPipeline(draft)))}
            variant="outline"
          >
            <Play aria-hidden className="size-4" />
            미리보기
          </Button>
          <Button disabled={!isDirty || problem !== undefined} onClick={save}>
            <Save aria-hidden className="size-4" />
            {isDirty ? '저장' : '저장됨'}
          </Button>
        </div>
      </PageHeader>

      <div aria-live="polite">
        {[refusal, problem].map(
          (message) =>
            message !== undefined && (
              <p
                key={message}
                className="flex items-center gap-2 border-b border-border px-4 py-1 text-warning"
              >
                <TriangleAlert aria-hidden className="size-4 shrink-0" />
                {message}
              </p>
            ),
        )}
        {!isDirty && summary !== undefined && summary.missingFolders.length > 0 && (
          <p className="border-b border-border px-4 py-1 text-warning">
            허용 폴더가 아닌 폴더가 있습니다. 설정에서 추가해야 켤 수 있습니다.
          </p>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="노드 추가" className="w-32 shrink-0 border-r border-border p-2">
          <p className="px-1 pb-1 text-xs text-muted-foreground">노드 추가</p>
          {Object.entries(NODE_TYPES)
            .filter(([, nodeType]) => !nodeType.trigger)
            .map(([type, { label }]) => {
              const Icon = NODE_ICONS[type];

              return (
                <Button
                  key={type}
                  className="w-full justify-start"
                  onClick={() => add(type)}
                  variant="ghost"
                >
                  <Icon aria-hidden className="size-4" />
                  {label}
                  <Plus aria-hidden className="ml-auto size-3 text-muted-foreground" />
                </Button>
              );
            })}
        </nav>

        <div className="min-w-0 flex-1">
          <Canvas
            onChange={change}
            onReady={(instance) => {
              flow.current = instance;
            }}
            onRefuse={setRefusal}
            onSelect={setSelected}
            pipeline={draft}
            selected={selected}
          />
        </div>

        {isPanelOpen && (
          <aside aria-label="옵션" className="w-64 shrink-0 overflow-y-auto border-l border-border">
            <OptionPanel onChange={change} pipeline={draft} run={run} selected={selected} />
          </aside>
        )}
      </div>

      {preview !== undefined && (
        <PreviewPanel onClose={() => setPreview(undefined)} result={preview} />
      )}
    </section>
  );
}
