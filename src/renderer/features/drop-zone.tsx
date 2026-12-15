import { File as FileIcon, Folder, MousePointerClick, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  pipelineId: string;
  name: string;
  isDropTarget: boolean;
  isReadyToDrop: boolean;
  canDrop: boolean;
  run: (command: () => Promise<void>) => void;
}

export function DropZone({ pipelineId, name, isDropTarget, isReadyToDrop, canDrop, run }: Props) {
  const zoneClass = cn(
    'flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-3 py-4 text-center text-muted-foreground transition-colors',
    isReadyToDrop && 'border-ring/60',
    isDropTarget && 'border-ring bg-muted text-foreground',
    !canDrop && 'opacity-60',
  );

  return (
    <div className={zoneClass} data-slot="drop-zone">
      {isDropTarget ? (
        <Upload aria-hidden className="size-6" />
      ) : (
        <MousePointerClick aria-hidden className="size-6" />
      )}
      <p className="text-sm">
        {isDropTarget ? '놓으면 바로 실행합니다' : '파일이나 폴더를 여기에 끌어다 놓으세요'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          aria-label={`${name} 파일 선택해서 실행`}
          disabled={!canDrop}
          onClick={() => run(() => window.tagIn.chooseAndRun(pipelineId, 'file'))}
          size="sm"
          variant="outline"
        >
          <FileIcon aria-hidden />
          파일 선택
        </Button>
        <Button
          aria-label={`${name} 폴더 선택해서 실행`}
          disabled={!canDrop}
          onClick={() => run(() => window.tagIn.chooseAndRun(pipelineId, 'folder'))}
          size="sm"
          variant="outline"
        >
          <Folder aria-hidden />
          폴더 선택
        </Button>
      </div>
    </div>
  );
}
