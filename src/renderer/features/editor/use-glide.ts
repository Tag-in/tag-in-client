import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PipelineNode } from '../../../shared/pipeline/index.ts';
import { prefersReducedMotion } from '@/lib/motion';

const GLIDE_MS = 240;

type Position = PipelineNode['position'];

interface Frame {
  from: ReadonlyMap<string, Position>;
  progress: number;
}

function mix(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

export function useGlide(nodes: readonly PipelineNode[], motionKey: number) {
  const shown = useRef(new Map<string, Position>());
  const [frame, setFrame] = useState<Frame>();

  function positionOf({ id, position }: PipelineNode): Position {
    const start = frame?.from.get(id);

    if (frame === undefined || start === undefined) {
      return position;
    }

    return {
      x: mix(start.x, position.x, frame.progress),
      y: mix(start.y, position.y, frame.progress),
    };
  }

  useLayoutEffect(() => {
    if (motionKey === 0 || prefersReducedMotion()) {
      return;
    }

    const from = new Map(shown.current);
    const startedAt = performance.now();

    let request = 0;

    function step(now: number): void {
      const elapsed = Math.min(1, (now - startedAt) / GLIDE_MS);
      const progress = 1 - (1 - elapsed) ** 3;

      if (elapsed === 1) {
        setFrame(undefined);

        return;
      }

      setFrame({ from, progress });
      request = requestAnimationFrame(step);
    }

    setFrame({ from, progress: 0 });
    request = requestAnimationFrame(step);

    return () => cancelAnimationFrame(request);
  }, [motionKey]);

  useEffect(() => {
    shown.current = new Map(nodes.map((node) => [node.id, positionOf(node)]));
  });

  return positionOf;
}
