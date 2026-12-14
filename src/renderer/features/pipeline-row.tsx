import { CircleCheck, CircleDashed, Copy, Ellipsis, Trash2, TriangleAlert } from 'lucide-react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface Props {
  pipeline: PipelineSummary;
  run: (command: () => Promise<void>) => void;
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

export function PipelineRow({ pipeline, run }: Props) {
  const { id, name, watchFolder, enabled, missingFolders } = pipeline;
  const { label, Icon, color } = status(pipeline);
  const needsSetup = missingFolders.length > 0;
  const otherMissing = missingFolders.filter((folder) => folder !== watchFolder);

  return (
    <tr className="border-b border-border last:border-0 hover:bg-muted/50">
      <td className="truncate px-3 py-2 font-medium" title={name}>
        {name}
      </td>
      <td className="px-3 py-2">
        <PathText path={watchFolder} />
        {needsSetup && (
          <p className="text-xs text-muted-foreground">
            폴더가 없거나 허용 폴더가 아닙니다. 설정에서 확인해 주세요.
          </p>
        )}
        {otherMissing.map((folder) => (
          <PathText key={folder} path={folder} />
        ))}
      </td>
      <td className="px-3 py-2">
        <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', color)}>
          <Icon aria-hidden className="size-4" />
          {label}
        </span>
      </td>
      <td className="px-3 py-2">
        <Switch
          aria-label={`${name} 켜기`}
          checked={enabled}
          disabled={needsSetup && !enabled}
          onCheckedChange={(checked) => run(() => window.tagIn.setPipelineEnabled(id, checked))}
        />
      </td>
      <td className="px-3 py-1 text-right">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button aria-label={`${name} 동작`} className="w-9 px-0" variant="ghost">
              <Ellipsis aria-hidden className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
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
      </td>
    </tr>
  );
}
