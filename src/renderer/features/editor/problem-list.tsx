import { OctagonX, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Problem } from './problems.ts';

interface Props {
  problems: readonly Problem[];
  names: ReadonlyMap<string, string>;
  onShow: (nodeId: string) => void;
}

export function ProblemList({ problems, names, onShow }: Props) {
  return (
    <ul className="max-h-28 overflow-y-auto border-b border-border py-1">
      {problems.map(({ id, level, nodeId, message }) => (
        <li
          key={`${id}:${nodeId}:${message}`}
          className={cn(
            'flex items-center gap-2 px-4',
            level === 'block' ? 'text-destructive' : 'text-warning',
          )}
        >
          {level === 'block' ? (
            <OctagonX aria-hidden className="size-4 shrink-0" />
          ) : (
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
          )}
          <span className="sr-only">{level === 'block' ? '저장할 수 없음: ' : '주의: '}</span>
          {nodeId === undefined ? (
            message
          ) : (
            <button
              className="rounded-sm py-0.5 text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={() => onShow(nodeId)}
              type="button"
            >
              {names.get(nodeId)}: {message}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
