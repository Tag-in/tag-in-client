import { useState, type DragEvent } from 'react';
import {
  CircleCheck,
  CircleDashed,
  Copy,
  Ellipsis,
  File as FileIcon,
  Folder,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface Props {
  pipeline: PipelineSummary;
  run: (command: () => Promise<void>) => void;
  onEdit: (id: string) => void;
}

function status({ enabled, missingFolders }: PipelineSummary) {
  if (missingFolders.length > 0) {
    return { label: '설정 필요', Icon: TriangleAlert, color: 'text-warning' };
  }

  if (enabled) {
    return { label: '켜짐', Icon: CircleCheck, color: 'text-success' };
  }

  return { label: '꺼짐', Icon: CircleDashed, color: 'text-muted-foreground' };
}

export function PipelineRow({ pipeline, run, onEdit }: Props) {
  const { id, name, watchFolder, enabled, missingFolders, activity } = pipeline;
  const { label, Icon, color } = status(pipeline);
  const needsSetup = missingFolders.length > 0;
  const otherMissing = missingFolders.filter((folder) => folder !== watchFolder);

  const [isDropTarget, setDropTarget] = useState(false);

  function dragOver(event: DragEvent) {
    if (needsSetup || !event.dataTransfer.types.includes('Files')) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropTarget(true);
  }

  function dragLeave(event: DragEvent) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDropTarget(false);
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDropTarget(false);

    const files = Array.from(event.dataTransfer.files);

    if (!needsSetup && files.length > 0) {
      run(() => window.tagIn.runFiles(id, files));
    }
  }

  return (
    <TableRow
      className={cn(
        'hover:bg-muted/50',
        isDropTarget && 'bg-muted outline-2 -outline-offset-2 outline-ring',
      )}
      onDragLeave={dragLeave}
      onDragOver={dragOver}
      onDrop={drop}
    >
      <TableCell title={name}>
        <button
          aria-label={`${name} 편집`}
          className="block max-w-full truncate rounded-sm text-left underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => onEdit(id)}
          type="button"
        >
          {name}
        </button>
      </TableCell>
      <TableCell>
        <PathText path={watchFolder} />
        {needsSetup && (
          <p className="text-xs text-muted-foreground">
            폴더가 없거나 허용 폴더가 아닙니다. 설정에서 확인해 주세요.
          </p>
        )}
        {otherMissing.map((folder) => (
          <PathText key={folder} path={folder} />
        ))}
      </TableCell>
      <TableCell>
        <Badge className={color}>
          <Icon aria-hidden />
          {label}
        </Badge>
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
      </TableCell>
      <TableCell>
        <Switch
          aria-label={`${name} 켜기`}
          checked={enabled}
          disabled={needsSetup && !enabled}
          onCheckedChange={(checked) => run(() => window.tagIn.setPipelineEnabled(id, checked))}
        />
      </TableCell>
      <TableCell className="text-right">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button aria-label={`${name} 동작`} className="w-8 px-0" variant="ghost">
              <Ellipsis aria-hidden className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              disabled={needsSetup}
              onSelect={() => run(() => window.tagIn.chooseAndRun(id, 'file'))}
            >
              <FileIcon aria-hidden className="size-4" />
              파일 실행…
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={needsSetup}
              onSelect={() => run(() => window.tagIn.chooseAndRun(id, 'folder'))}
            >
              <Folder aria-hidden className="size-4" />
              폴더 실행…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run(() => window.tagIn.duplicatePipeline(id))}>
              <Copy aria-hidden className="size-4" />
              복제
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => run(() => navigator.clipboard.writeText(watchFolder))}
            >
              <Copy aria-hidden className="size-4" />
              폴더 경로 복사
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onSelect={() => run(() => window.tagIn.removePipeline(id))}
            >
              <Trash2 aria-hidden className="size-4" />
              삭제
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}
