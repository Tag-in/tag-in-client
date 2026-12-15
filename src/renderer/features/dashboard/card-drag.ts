import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { CardId } from '../../../shared/dashboard/index.ts';
import { prefersReducedMotion } from '@/lib/motion';
import { cardsIn } from './card-motion.ts';

const START_DISTANCE = 4;

const SWAP_DISTANCE = 24;

const SCROLL_EDGE = 80;

const SCROLL_STEP = 14;

interface Options {
  grid: RefObject<HTMLElement | null>;
  onHover: (dragged: CardId, target: CardId) => void;
  onDrop: () => void;
  onCancel: () => void;
}

function scrollerOf(element: HTMLElement): Element {
  let parent = element.parentElement;

  while (parent !== null) {
    const { overflowY } = getComputedStyle(parent);

    if (overflowY === 'auto' || overflowY === 'scroll') {
      return parent;
    }

    parent = parent.parentElement;
  }

  return document.documentElement;
}

function cardAt(grid: HTMLElement, left: number, top: number): CardId | undefined {
  const found = cardsIn(grid).find(
    (card) =>
      left >= card.offsetLeft &&
      left <= card.offsetLeft + card.offsetWidth &&
      top >= card.offsetTop &&
      top <= card.offsetTop + card.offsetHeight,
  );

  return found?.dataset.card as CardId | undefined;
}

export function useCardDrag(options: Options) {
  const latest = useRef(options);
  const stop = useRef<() => void>(undefined);
  const [dragging, setDragging] = useState<CardId>();

  latest.current = options;

  useEffect(() => () => stop.current?.(), []);

  function start(event: PointerEvent<HTMLElement>, id: CardId): void {
    const control = (event.target as Element).closest('button, [role="combobox"]');

    if (event.button !== 0 || control !== null || stop.current !== undefined) {
      return;
    }

    event.preventDefault();

    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    const grab = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const origin = { x: event.clientX, y: event.clientY };
    const pointer = { ...origin };
    const scroller = scrollerOf(card);
    const events = new AbortController();

    let isActive = false;
    let lastTarget: CardId | undefined;
    let swappedAt = { left: -Infinity, top: -Infinity };
    let frame = 0;

    function follow(): void {
      const grid = latest.current.grid.current!;
      const bounds = grid.getBoundingClientRect();
      const maxLeft = grid.offsetWidth - card.offsetWidth;
      const maxTop = grid.offsetHeight - card.offsetHeight;
      const left = Math.min(Math.max(pointer.x - grab.x - bounds.left, 0), maxLeft);
      const top = Math.min(Math.max(pointer.y - grab.y - bounds.top, 0), maxTop);
      const shiftX = left - card.offsetLeft;
      const shiftY = top - card.offsetTop;
      const lift = prefersReducedMotion() ? '' : ' scale(1.01)';

      card.style.transform = `translate(${shiftX}px, ${shiftY}px)${lift}`;
    }

    function tick(): void {
      const area = scroller.getBoundingClientRect();

      if (pointer.y < Math.max(area.top, 0) + SCROLL_EDGE) {
        scroller.scrollTop -= SCROLL_STEP;
      }

      if (pointer.y > Math.min(area.bottom, window.innerHeight) - SCROLL_EDGE) {
        scroller.scrollTop += SCROLL_STEP;
      }

      const grid = latest.current.grid.current!;
      const bounds = grid.getBoundingClientRect();
      const position = { left: pointer.x - bounds.left, top: pointer.y - bounds.top };
      const target = cardAt(grid, position.left, position.top);
      const travelled = Math.hypot(position.left - swappedAt.left, position.top - swappedAt.top);
      const isNewTarget = target !== undefined && target !== id && target !== lastTarget;

      if (isNewTarget && travelled >= SWAP_DISTANCE) {
        swappedAt = position;
        lastTarget = target;
        flushSync(() => latest.current.onHover(id, target));
      }

      if (target === undefined || target === id) {
        lastTarget = undefined;
      }

      follow();
      frame = requestAnimationFrame(tick);
    }

    function finish(isDropped: boolean): void {
      cancelAnimationFrame(frame);
      events.abort();
      stop.current = undefined;

      if (!isActive) {
        return;
      }

      const from = card.style.transform;

      card.style.transform = '';
      delete card.dataset.dragging;
      setDragging(undefined);

      if (!prefersReducedMotion()) {
        card.animate(
          { transform: [from, 'translate(0, 0)'] },
          { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
      }

      if (isDropped) {
        latest.current.onDrop();
      } else {
        latest.current.onCancel();
      }
    }

    function move(next: globalThis.PointerEvent): void {
      pointer.x = next.clientX;
      pointer.y = next.clientY;

      const distance = Math.hypot(pointer.x - origin.x, pointer.y - origin.y);

      if (!isActive && distance >= START_DISTANCE) {
        isActive = true;
        card.dataset.dragging = '';
        setDragging(id);
        frame = requestAnimationFrame(tick);
      }
    }

    function cancelOnEscape(pressed: KeyboardEvent): void {
      if (pressed.key === 'Escape') {
        finish(false);
      }
    }

    const { signal } = events;

    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', () => finish(true), { signal });
    window.addEventListener('pointercancel', () => finish(false), { signal });
    window.addEventListener('keydown', cancelOnEscape, { signal });
    stop.current = () => finish(false);
  }

  return { dragging, start };
}
