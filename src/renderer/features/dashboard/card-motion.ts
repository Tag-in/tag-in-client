import { useLayoutEffect, useRef, type RefObject } from 'react';

const MOVE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };

const LEAVE_MS = 150;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function cardsIn(grid: HTMLElement): HTMLElement[] {
  return [...grid.querySelectorAll<HTMLElement>(':scope > [data-card]')];
}

export async function leave(element: Element): Promise<void> {
  if (prefersReducedMotion()) {
    return;
  }

  const animation = element.animate(
    { opacity: [1, 0], transform: ['scale(1)', 'scale(0.95)'] },
    { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' },
  );

  await animation.finished;
}

export function useCardMotion(grid: RefObject<HTMLElement | null>, layoutKey: string): () => void {
  const before = useRef<Map<string, DOMRect>>(undefined);

  function capture(): void {
    const cards = grid.current === null ? [] : cardsIn(grid.current);

    before.current = new Map(
      cards.map((card) => [card.dataset.card!, card.getBoundingClientRect()]),
    );
  }

  useLayoutEffect(() => {
    const previous = before.current;
    before.current = undefined;

    if (previous === undefined || grid.current === null || prefersReducedMotion()) {
      return;
    }

    for (const card of cardsIn(grid.current)) {
      if (card.dataset.dragging !== undefined) {
        continue;
      }

      const from = previous.get(card.dataset.card!);

      if (from === undefined) {
        card.animate({ opacity: [0, 1], transform: ['scale(0.95)', 'scale(1)'] }, MOVE);
        continue;
      }

      for (const animation of card.getAnimations()) {
        animation.cancel();
      }

      const to = card.getBoundingClientRect();
      const shiftX = from.left - to.left;
      const shiftY = from.top - to.top;

      if (shiftX !== 0 || shiftY !== 0 || from.width !== to.width) {
        card.animate(
          {
            transform: [`translate(${shiftX}px, ${shiftY}px)`, 'translate(0, 0)'],
            width: [`${from.width}px`, `${to.width}px`],
          },
          MOVE,
        );
      }
    }
  }, [grid, layoutKey]);

  return capture;
}
