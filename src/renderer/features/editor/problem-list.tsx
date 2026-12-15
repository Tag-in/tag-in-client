import { TriangleAlert } from 'lucide-react';
import type { Problem } from './problems.ts';

interface Props {
  problems: readonly Problem[];
  names: ReadonlyMap<string, string>;
  onShow: (nodeId: string) => void;
}

export function ProblemList({ problems, names, onShow }: Props) {
  return (
    <ul className="max-h-28 overflow-y-auto border-b border-border py-1 text-warning">
      {problems.map(({ nodeId, message }) => (
        <li key={`${nodeId}:${message}`} className="flex items-center gap-2 px-4">
          <TriangleAlert aria-hidden className="size-4 shrink-0" />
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
