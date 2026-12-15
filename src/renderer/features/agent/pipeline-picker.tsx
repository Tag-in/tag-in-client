import { ChevronDown, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { PipelineSummary } from '../../../shared/ipc/index.ts';

interface Props {
  pipelines: readonly PipelineSummary[];
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
}

const NONE = 'none';

export function PipelinePicker({ pipelines, selectedId, onSelect }: Props) {
  const selected = pipelines.find((pipeline) => pipeline.id === selectedId);
  const label =
    selected === undefined ? '작업할 파이프라인 고르기' : `작업할 파이프라인: ${selected.name}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={label}
          className="max-w-44 min-w-0 px-2 text-muted-foreground data-[selected=true]:text-foreground"
          data-selected={selected !== undefined}
          size="sm"
          title={label}
          type="button"
          variant="ghost"
        >
          <Workflow aria-hidden />
          <span className="truncate">{selected?.name ?? '파이프라인'}</span>
          <ChevronDown aria-hidden className="size-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64" side="top">
        <DropdownMenuLabel>작업할 파이프라인</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {pipelines.length === 0 && (
          <DropdownMenuItem disabled>아직 파이프라인이 없습니다</DropdownMenuItem>
        )}
        <DropdownMenuRadioGroup
          onValueChange={(value) => onSelect(value === NONE ? undefined : value)}
          value={selectedId ?? NONE}
        >
          <DropdownMenuRadioItem value={NONE}>고르지 않음</DropdownMenuRadioItem>
          {pipelines.map((pipeline) => (
            <DropdownMenuRadioItem key={pipeline.id} value={pipeline.id}>
              <span className="truncate">{pipeline.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
