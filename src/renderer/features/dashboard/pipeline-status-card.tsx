import type { PipelineSummary } from '../../../shared/ipc/index.ts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useFileDrop } from '../file-drop.ts';
import { StatusBadge } from '../history/status-badge.tsx';
import {
  isBlocked,
  isFunction,
  isManual,
  PIPELINE_STATES,
  pipelineState,
} from '../pipeline-status.ts';

interface Props {
  pipelines: PipelineSummary[];
  run: (command: () => Promise<void>) => void;
  onEdit: (id: string) => void;
}

function Row({ pipeline, run, onEdit }: Omit<Props, 'pipelines'> & { pipeline: PipelineSummary }) {
  const { id, name, enabled } = pipeline;
  const { isDropTarget, isReadyToDrop, handlers } = useFileDrop(pipeline, run);

  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-md border border-transparent px-2 py-1',
        isReadyToDrop && 'border-dashed border-ring/60',
        isDropTarget && 'border-solid border-ring bg-muted',
      )}
      {...handlers}
    >
      <button
        aria-label={`${name} 편집`}
        className="min-w-0 flex-1 truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onEdit(id)}
        type="button"
      >
        {name}
      </button>
      {isDropTarget ? (
        <span className="text-xs font-medium">놓으면 바로 실행</span>
      ) : (
        <StatusBadge status={PIPELINE_STATES[pipelineState(pipeline)]} />
      )}
      {!isManual(pipeline) && !isFunction(pipeline) && (
        <Switch
          aria-label={`${name} 켜기`}
          checked={enabled}
          disabled={isBlocked(pipeline) && !enabled}
          onCheckedChange={(checked) => run(() => window.tagIn.setPipelineEnabled(id, checked))}
        />
      )}
    </li>
  );
}

export function PipelineStatusCard({ pipelines, run, onEdit }: Props) {
  return (
    <Card className="shadow-xs">
      <CardHeader>
        <CardTitle className="leading-none">파이프라인</CardTitle>
        <CardDescription>파일을 목록의 파이프라인에 끌어다 놓으면 바로 실행합니다</CardDescription>
      </CardHeader>
      <CardContent>
        {pipelines.length === 0 && (
          <p className="text-muted-foreground">아직 파이프라인이 없습니다.</p>
        )}
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {pipelines.map((pipeline) => (
            <Row key={pipeline.id} onEdit={onEdit} pipeline={pipeline} run={run} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
