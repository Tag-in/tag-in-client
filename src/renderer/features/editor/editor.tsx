import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import {
  ArrowLeft,
  Braces,
  Network,
  Play,
  Plus,
  Redo2,
  Save,
  TriangleAlert,
  Undo2,
  Variable,
} from 'lucide-react';
import type { PipelineSummary, PreviewResult, ProgramSummary } from '../../../shared/ipc/index.ts';
import type { Pipeline } from '../../../shared/pipeline/index.ts';
import { AddNodeDialog } from './add-node-dialog.tsx';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { IS_MAC } from '@/lib/platform';
import { JsonDialog } from '../json/json-dialog.tsx';
import { Canvas } from './canvas.tsx';
import {
  addNode,
  changeVariable,
  declareVariable,
  duplicateNode,
  removeVariable,
  renameVariable,
} from './draft.ts';
import type { StepNode } from './flow-node.tsx';
import { endGroup, record, redo, startHistory, undo, type History } from './history.ts';
import { nodeNames } from './names.ts';
import { arrange } from './layout.ts';
import { NodeInspector } from './node-inspector.tsx';
import { OptionPanel } from './option-panel.tsx';
import { GateDialog, type GateState } from './gate-dialog.tsx';
import { PreviewDialog } from './preview-dialog.tsx';
import { ProblemList } from './problem-list.tsx';
import { blockingOf, problemsOf } from './problems.ts';
import { commandOf, shortcutLabels } from './shortcuts.ts';
import { VariablesDialog } from './variables-dialog.tsx';

const NARROW_WIDTH = 900;

const SHORTCUTS = shortcutLabels(IS_MAC);

function textFieldOf(element: unknown): HTMLInputElement | undefined {
  return element instanceof HTMLInputElement ? element : undefined;
}

interface Props {
  id: string;
  summary?: PipelineSummary;
  pipelines: readonly PipelineSummary[];
  programs: readonly ProgramSummary[];
  run: (command: () => Promise<void>) => void;
  onClose: () => void;
  onDirty: (isDirty: boolean) => void;
}

export function Editor({ id, summary, pipelines, programs, run, onClose, onDirty }: Props) {
  const [saved, setSaved] = useState<Pipeline>();
  const [history, setHistory] = useState<History>();
  const [selected, setSelected] = useState<string>();
  const [refusal, setRefusal] = useState<string>();
  const [preview, setPreview] = useState<PreviewResult>();
  const [gate, setGate] = useState<GateState>();
  const [isNarrow, setNarrow] = useState(window.innerWidth < NARROW_WIDTH);
  const [shownId, setShownId] = useState<string>();
  const [dismissedId, setDismissedId] = useState<string>();
  const [isAdding, setAdding] = useState(false);
  const [isJsonOpen, setJsonOpen] = useState(false);
  const [isVariablesOpen, setVariablesOpen] = useState(false);
  const [motionKey, setMotionKey] = useState(0);
  const addedId = useRef<string>(undefined);
  const addButton = useRef<HTMLButtonElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);
  const canvasBox = useRef<HTMLDivElement>(null);
  const flow = useRef<ReactFlowInstance<StepNode>>(null);

  const draft = history?.present;
  const problems = draft ? problemsOf(draft, programs) : [];
  const hasProblems = blockingOf(problems).length > 0;
  const hasNotes = problems.length > 0;
  const names = draft ? nodeNames(draft) : new Map<string, string>();
  const isDirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const node = draft?.nodes.find((candidate) => candidate.id === selected);
  const nodeId = node?.id;
  const isInspecting = nodeId !== undefined && !(isNarrow && dismissedId === nodeId);

  if (nodeId !== undefined && nodeId !== shownId) {
    setShownId(nodeId);
  }

  useEffect(() => {
    if (nodeId === undefined || isNarrow) {
      return;
    }

    const timer = setTimeout(() => reveal(nodeId), 220);

    return () => clearTimeout(timer);
  }, [nodeId, isNarrow]);

  const load = useCallback(() => {
    run(async () => {
      const pipeline = await window.tagIn.readPipeline(id);

      setSaved(pipeline);
      setHistory(startHistory(pipeline));
    });
  }, [id, run]);

  useEffect(load, [load]);

  useEffect(() => {
    const narrow = window.matchMedia(`(width < ${NARROW_WIDTH}px)`);
    const follow = (event: MediaQueryListEvent) => setNarrow(event.matches);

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

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const command = commandOf(event, IS_MAC);

      if (command === undefined || isJsonOpen) {
        return;
      }

      if (command !== 'save' && textFieldOf(event.target) !== undefined) {
        return;
      }

      event.preventDefault();

      if (command === 'duplicate') {
        duplicate(nodeId);
      } else if (command !== 'save') {
        step(command === 'undo' ? undo : redo);
      } else if (isDirty && !hasProblems) {
        save();
      }
    }

    window.addEventListener('keydown', handleShortcut);

    return () => window.removeEventListener('keydown', handleShortcut);
  });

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

  function glide(): void {
    setMotionKey((current) => current + 1);
  }

  function step(move: (current: History) => History): void {
    glide();
    travel(move);
  }

  function travel(step: (current: History) => History): void {
    setRefusal(undefined);
    setPreview(undefined);
    setHistory((current) => current && step(current));
  }

  function change(
    update: (current: Pipeline) => Pipeline,
    group: unknown = textFieldOf(document.activeElement),
  ): void {
    travel((current) => record(current, update(current.present), group));
  }

  function reveal(id: string): void {
    const instance = flow.current;
    const target = instance?.getNode(id);
    const box = canvasBox.current;

    if (!instance || !target || !box) {
      return;
    }

    const { x: left, y: top, zoom } = instance.getViewport();
    const width = target.measured?.width ?? 0;
    const overflow = (target.position.x + width) * zoom + left + 24 - box.clientWidth;

    if (overflow > 0) {
      instance.setViewport({ x: left - overflow, y: top, zoom }, { duration: 200 });
    }
  }

  function focusNode(id?: string): void {
    const element = canvasBox.current?.querySelector<HTMLElement>(
      `.react-flow__node[data-id="${id}"]`,
    );

    element?.focus();
  }

  function show(id: string): void {
    setSelected(id);
    setDismissedId(undefined);
    requestAnimationFrame(() => {
      reveal(id);
      focusNode(id);
    });
  }

  function deselect(): void {
    if (isNarrow) {
      setDismissedId(nodeId);
    } else {
      setSelected(undefined);
    }
  }

  function remove(id: string): void {
    run(async () => {
      await flow.current?.deleteElements({ nodes: [{ id }] });
      addButton.current?.focus();
    });
  }

  function focusAdded(event: Event): void {
    const id = addedId.current;
    addedId.current = undefined;

    event.preventDefault();

    if (id === undefined) {
      addButton.current?.focus();

      return;
    }

    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[data-node-heading]')?.focus();
    });
  }

  function closeGroup(): void {
    setHistory((current) => current && endGroup(current));
  }

  function add(type: string): void {
    const added = addNode(draft!, type, selected);

    glide();
    change(() => added.pipeline);
    setRefusal(added.notice);
    setSelected(added.id);
    setDismissedId(undefined);
    setAdding(false);
    addedId.current = added.id;
    setTimeout(() => flow.current?.fitView({ maxZoom: 1, duration: 200 }), 220);
  }

  function duplicate(id?: string): void {
    const copy = id === undefined ? undefined : duplicateNode(draft!, id);

    if (copy === undefined) {
      return;
    }

    change(() => copy.pipeline);
    setSelected(copy.id);
    setDismissedId(undefined);
    setTimeout(() => reveal(copy.id), 220);
  }

  function arrangeNodes(): void {
    glide();
    change(arrange);
    setTimeout(() => flow.current?.fitView({ maxZoom: 1, duration: 200 }), 260);
  }

  async function previewFile(): Promise<void> {
    const result = await window.tagIn.previewPipelineFile(draft!);

    if (result !== undefined) {
      setPreview(result);
    }
  }

  function focusPreviewButton(event: Event): void {
    event.preventDefault();
    previewButton.current?.focus();
  }

  function openJson(): void {
    if (isDirty) {
      setRefusal('저장하거나 실행 취소한 뒤에 JSON을 열 수 있습니다');

      return;
    }

    setJsonOpen(true);
  }

  function reload(): void {
    setSelected(undefined);
    setShownId(undefined);
    setRefusal(undefined);
    setPreview(undefined);
    glide();
    load();
  }

  function persist(sent: Pipeline, isForced: boolean): void {
    run(async () => {
      await window.tagIn.savePipeline(sent, isForced);
      setSaved(sent);
    });
  }

  function save(): void {
    const sent = { ...draft!, name: draft!.name.trim() };
    const staticNotes = problems.map(({ level, nodeId, message }) => ({ level, nodeId, message }));

    setHistory((current) => current && { ...endGroup(current), present: sent });
    run(async () => {
      const result = await window.tagIn.checkPipeline(sent);
      const findings = [...staticNotes, ...result.findings];

      if (findings.length === 0) {
        await window.tagIn.savePipeline(sent, false);
        setSaved(sent);

        return;
      }

      setGate({ ...result, name: sent.name, findings });
    });
  }

  function saveAfterGate(isForced: boolean): void {
    const sent = { ...draft!, name: draft!.name.trim() };

    setGate(undefined);
    persist(sent, isForced);
  }

  return (
    <section className="flex h-full min-h-0 flex-col" onBlur={closeGroup}>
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
            aria-label="실행 취소"
            size="icon"
            disabled={history!.past.length === 0}
            onClick={() => step(undo)}
            title={`실행 취소 (${SHORTCUTS.undo})`}
            variant="ghost"
          >
            <Undo2 aria-hidden className="size-4" />
          </Button>
          <Button
            aria-label="다시 실행"
            size="icon"
            disabled={history!.future.length === 0}
            onClick={() => step(redo)}
            title={`다시 실행 (${SHORTCUTS.redo})`}
            variant="ghost"
          >
            <Redo2 aria-hidden className="size-4" />
          </Button>
          <Button onClick={openJson} variant="ghost">
            <Braces aria-hidden className="size-4" />
            JSON
          </Button>
          <Button
            disabled={hasProblems || draft.nodes.some((node) => node.type === 'function')}
            title={
              draft.nodes.some((node) => node.type === 'function')
                ? '호출하는 파이프라인에서 미리보기 하세요'
                : undefined
            }
            onClick={() => run(async () => setPreview(await window.tagIn.previewPipeline(draft)))}
            ref={previewButton}
            variant="outline"
          >
            <Play aria-hidden className="size-4" />
            미리보기
          </Button>
          <Button
            disabled={!isDirty || hasProblems}
            onClick={save}
            title={`저장 (${SHORTCUTS.save})`}
          >
            <Save aria-hidden className="size-4" />
            {isDirty ? '저장' : '저장됨'}
          </Button>
        </div>
      </PageHeader>

      <div aria-live="polite">
        {refusal !== undefined && (
          <p className="flex items-center gap-2 border-b border-border px-4 py-1 text-warning">
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
            {refusal}
          </p>
        )}
        {hasNotes && <ProblemList names={names} onShow={show} problems={problems} />}
        {!isDirty && summary !== undefined && summary.missingFolders.length > 0 && (
          <p className="border-b border-border px-4 py-1 text-warning">
            허용 폴더가 아닌 폴더가 있습니다. 설정에서 추가해야 켤 수 있습니다.
          </p>
        )}
        {!isDirty && summary?.commandState === 'approval' && (
          <p className="border-b border-border px-4 py-1 text-warning">
            명령을 승인해야 켜거나 실행할 수 있습니다. 파이프라인 목록에서 승인해 주세요.
          </p>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <div
          ref={canvasBox}
          className="relative min-w-0 flex-1"
          onKeyDownCapture={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              setDismissedId(undefined);
            }
          }}
        >
          <div
            aria-label="캔버스 도구"
            className="absolute top-3 left-3 z-10 flex gap-1 rounded-xl bg-card p-1 shadow-sm ring-1 ring-foreground/10"
            role="toolbar"
          >
            <Button onClick={() => setAdding(true)} ref={addButton} size="sm" variant="ghost">
              <Plus aria-hidden />
              노드 추가
            </Button>
            <Button onClick={() => setVariablesOpen(true)} size="sm" variant="ghost">
              <Variable aria-hidden />
              변수
            </Button>
            <Button onClick={arrangeNodes} size="sm" variant="ghost">
              <Network aria-hidden className="-rotate-90" />
              자동 정렬
            </Button>
          </div>
          <Canvas
            onChange={change}
            onGroupEnd={closeGroup}
            onOpen={() => setDismissedId(undefined)}
            onReady={(instance) => {
              flow.current = instance;
            }}
            onRefuse={setRefusal}
            onSelect={setSelected}
            pipeline={draft}
            problems={problems}
            motionKey={motionKey}
            selected={selected}
          />
        </div>

        <NodeInspector
          isNarrow={isNarrow}
          isOpen={isInspecting}
          onClose={deselect}
          onReturnFocus={() => focusNode(shownId)}
        >
          <OptionPanel
            nodeId={shownId}
            onChange={change}
            onClose={() => {
              deselect();
              focusNode(shownId);
            }}
            onRemove={remove}
            onDuplicate={duplicate}
            duplicateShortcut={SHORTCUTS.duplicate}
            pipeline={draft}
            pipelines={pipelines}
            programs={programs}
            run={run}
          />
        </NodeInspector>
      </div>

      <AddNodeDialog
        after={nodeId && names.get(nodeId)}
        isOpen={isAdding}
        onClose={() => setAdding(false)}
        onCloseAutoFocus={focusAdded}
        onPick={add}
      />

      <VariablesDialog
        isOpen={isVariablesOpen}
        onChange={(name, declaration) =>
          change((current) => changeVariable(current, name, declaration), name)
        }
        onClose={() => setVariablesOpen(false)}
        onDeclare={() => change(declareVariable)}
        onRemove={(name) => change((current) => removeVariable(current, name))}
        onRename={(from, to) => change((current) => renameVariable(current, from, to))}
        pipeline={draft}
        run={run}
        saved={saved}
      />

      {isJsonOpen && (
        <JsonDialog
          description="저장하면 캔버스를 다시 그리고 실행 취소 기록을 비웁니다. id와 schemaVersion은 바꿀 수 없습니다."
          onClose={() => setJsonOpen(false)}
          onSaved={reload}
          target={{ kind: 'pipeline', id }}
          title="파이프라인 JSON"
        />
      )}

      <GateDialog
        names={names}
        onBack={() => setGate(undefined)}
        onSave={saveAfterGate}
        state={gate}
      />

      <PreviewDialog
        onClose={() => setPreview(undefined)}
        onCloseAutoFocus={focusPreviewButton}
        onPickFile={previewFile}
        result={preview}
      />
    </section>
  );
}
