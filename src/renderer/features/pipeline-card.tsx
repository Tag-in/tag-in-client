import {
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  File as FileIcon,
  Folder,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import { NODE_TYPES } from '../../shared/pipeline/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { NODE_ICONS } from './editor/node-style.ts';
import { DropZone } from './drop-zone.tsx';
import { useFileDrop } from './file-drop.ts';
import { StatusBadge } from './history/status-badge.tsx';
import { STATUSES } from './history/status.ts';
import {
  hasAction,
  isBlocked,
  isFunction,
  isManual,
  PIPELINE_STATES,
  pipelineState,
  setupProblems,
} from './pipeline-status.ts';

interface Props {
  pipeline: PipelineSummary;
  sharedWith: string[];
  run: (command: () => Promise<void>) => void;
  onEdit: (id: string) => void;
  onShowHistory: (id: string) => void;
}

const SHORT_TIME: Intl.DateTimeFormatOptions = {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

function NodeFlow({ nodeTypes }: { nodeTypes: string[] }) {
  return (
    <ol aria-label="처리 순서" className="flex flex-wrap items-center gap-1">
      {nodeTypes.map((type, index) => {
        const Icon = NODE_ICONS[type];
        const label = NODE_TYPES[type].label;

        return (
          <li key={`${type}-${index}`} className="flex items-center gap-1">
            {index > 0 && <ChevronRight aria-hidden className="size-3 text-muted-foreground" />}
            <span
              className="flex size-7 items-center justify-center rounded-lg border bg-muted text-muted-foreground"
              title={label}
            >
              <Icon aria-hidden className="size-4" />
              <span className="sr-only">{label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function CardMenu({ pipeline, run, onEdit }: Omit<Props, 'onShowHistory' | 'sharedWith'>) {
  const { id, name, watchFolder } = pipeline;
  const blocked = isBlocked(pipeline);
  const canRun = !isFunction(pipeline);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button aria-label={`${name} 동작`} size="icon-sm" variant="ghost">
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => onEdit(id)}>
          <Pencil aria-hidden />
          편집
        </DropdownMenuItem>
        {canRun && (
          <>
            <DropdownMenuItem
              disabled={blocked}
              onSelect={() => run(() => window.tagIn.chooseAndRun(id, 'file'))}
            >
              <FileIcon aria-hidden />
              파일 실행…
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={blocked}
              onSelect={() => run(() => window.tagIn.chooseAndRun(id, 'folder'))}
            >
              <Folder aria-hidden />
              폴더 실행…
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem onSelect={() => run(() => window.tagIn.duplicatePipeline(id))}>
          <Copy aria-hidden />
          복제
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            run(async () => {
              await window.tagIn.exportPipeline(id);
            })
          }
        >
          <Download aria-hidden />
          내보내기
        </DropdownMenuItem>
        {!isManual(pipeline) && !isFunction(pipeline) && (
          <DropdownMenuItem onSelect={() => run(() => navigator.clipboard.writeText(watchFolder))}>
            <Copy aria-hidden />
            폴더 경로 복사
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => run(() => window.tagIn.removePipeline(id))}
          variant="destructive"
        >
          <Trash2 aria-hidden />
          삭제
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PipelineCard({ pipeline, sharedWith, run, onEdit, onShowHistory }: Props) {
  const { id, name, watchFolder, enabled, missingFolders, unallowedFolders } = pipeline;
  const { commandState, nodeTypes, activity } = pipeline;
  const { isDropTarget, isReadyToDrop, canDrop, handlers } = useFileDrop(pipeline, run);
  const isFunctionPipeline = isFunction(pipeline);
  const isManualPipeline = isManual(pipeline) && !isFunctionPipeline;
  const problems = setupProblems(pipeline);
  const otherMissing = missingFolders.filter((folder) => folder !== watchFolder);
  const lastRun = activity?.lastRun;

  return (
    <Card
      className={cn(
        'relative shadow-xs',
        isReadyToDrop && !isManualPipeline && 'border-dashed border-ring/60',
        isDropTarget && 'bg-muted ring-2 ring-ring',
      )}
      data-slot="pipeline-card"
      {...handlers}
    >
      <CardHeader>
        <CardTitle className="min-w-0">
          <button
            aria-label={`${name} 편집`}
            className="block max-w-full truncate rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onEdit(id)}
            title={name}
            type="button"
          >
            {name}
          </button>
        </CardTitle>
        <CardAction>
          <CardMenu onEdit={onEdit} pipeline={pipeline} run={run} />
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <StatusBadge status={PIPELINE_STATES[pipelineState(pipeline)]} />
          {!isManual(pipeline) && !isFunctionPipeline && (
            <Switch
              aria-label={`${name} 켜기`}
              checked={enabled}
              disabled={isBlocked(pipeline) && !enabled}
              onCheckedChange={(checked) => run(() => window.tagIn.setPipelineEnabled(id, checked))}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-1 text-muted-foreground">
          {!isManual(pipeline) && !isFunctionPipeline && <PathText path={watchFolder} />}
          {otherMissing.map((folder) => (
            <PathText key={folder} path={folder} />
          ))}
          {problems.map((problem) => (
            <p key={problem} className="text-xs text-warning">
              {problem}
            </p>
          ))}
          {commandState === 'program' && (
            <p className="text-xs text-warning">
              명령 노드의 프로그램이 등록되어 있지 않습니다. 편집에서 골라 주세요.
            </p>
          )}
          {isFunctionPipeline && (
            <p className="text-xs">다른 파이프라인의 호출 노드에서만 실행됩니다.</p>
          )}
          {!hasAction(pipeline) && !isFunctionPipeline && (
            <p className="text-xs text-warning">
              파일을 바꾸는 노드가 없어 켜도 아무 일도 하지 않습니다.
            </p>
          )}
          {sharedWith.length > 0 && (
            <p className="text-xs text-warning">
              같은 폴더를 다른 파이프라인도 감시합니다: {sharedWith.join(', ')}
            </p>
          )}
        </div>

        {unallowedFolders.length > 0 && (
          <div className="flex justify-end">
            <Button
              onClick={() => run(() => window.tagIn.allowPipelineFolders(id))}
              size="sm"
              variant="outline"
            >
              폴더 허용…
            </Button>
          </div>
        )}

        {commandState === 'approval' && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-warning">명령을 승인해야 실행할 수 있습니다.</p>
            <Button
              onClick={() => run(() => window.tagIn.approvePipeline(id))}
              size="sm"
              variant="outline"
            >
              명령 승인…
            </Button>
          </div>
        )}

        {isManualPipeline && (
          <DropZone
            canDrop={canDrop}
            isDropTarget={isDropTarget}
            isReadyToDrop={isReadyToDrop}
            name={name}
            pipelineId={id}
            run={run}
          />
        )}

        <NodeFlow nodeTypes={nodeTypes} />

        {activity?.nextRun !== undefined && (
          <p className="text-xs text-muted-foreground">
            다음 실행 {new Date(activity.nextRun).toLocaleString('ko-KR', SHORT_TIME)}
          </p>
        )}

        {activity !== undefined && (activity.running || activity.waiting > 0) && (
          <p className="text-xs text-muted-foreground">
            {activity.running && '처리 중 '}
            {activity.waiting > 0 && `대기 ${activity.waiting}`}
          </p>
        )}
        {activity?.problem !== undefined && (
          <p className="truncate text-xs text-destructive" title={activity.problem}>
            {activity.problem}
          </p>
        )}
      </CardContent>

      <CardFooter className="justify-between gap-2 py-2">
        {lastRun === undefined && <span className="text-xs text-muted-foreground">실행 없음</span>}
        {lastRun !== undefined && (
          <>
            <span className="text-xs text-muted-foreground">
              {new Date(lastRun.startedAt).toLocaleString('ko-KR', SHORT_TIME)}
            </span>
            <StatusBadge status={STATUSES[lastRun.status]} />
          </>
        )}
        <Button
          aria-label={`${name} 실행 기록 보기`}
          className="ml-auto"
          onClick={() => onShowHistory(id)}
          size="sm"
          variant="ghost"
        >
          기록
        </Button>
      </CardFooter>

      {isDropTarget && !isManualPipeline && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-xl bg-background/80 font-medium"
        >
          <Upload className="size-5" />
          놓으면 바로 실행합니다
        </div>
      )}
    </Card>
  );
}
