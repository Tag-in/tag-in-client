import { ArrowDown, ArrowUp, EyeOff, GripVertical, LayoutGrid, Plus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  moveCard,
  sizesOf,
  type CardId,
  type CardSize,
  type DashboardCard,
  type SavedCard,
} from '../../../shared/dashboard/index.ts';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useCardDrag } from './card-drag.ts';
import { leave } from '@/lib/motion';
import { useCardMotion } from './card-motion.ts';

const SPANS: Record<CardSize, string> = {
  small: '@xl/main:col-span-3',
  medium: '@xl/main:col-span-6',
  wide: '@xl/main:col-span-6 @3xl/main:col-span-12',
};

const SIZE_LABELS: Record<CardSize, string> = {
  small: '작게',
  medium: '보통',
  wide: '넓게',
};

type Direction = 'earlier' | 'later';

export interface BoardCard {
  title: string;
  content: ReactNode;
}

interface Props {
  cards: Record<CardId, BoardCard>;
  layout: DashboardCard[];
  onChange: (layout: SavedCard[]) => Promise<void>;
}

interface Preview {
  base: string;
  cards: DashboardCard[];
}

export function CardBoard({ cards, layout, onChange }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef<{ id: CardId; direction: Direction }>(undefined);
  const [preview, setPreview] = useState<Preview>();

  const base = JSON.stringify(layout);
  const current = preview?.base === base ? preview.cards : layout;
  const layoutKey = JSON.stringify(current);
  const capture = useCardMotion(grid, layoutKey);

  const { dragging, start } = useCardDrag({
    grid,
    onHover: (dragged, target) => show(moveCard(current, dragged, target)),
    onDrop: () => save(current),
    onCancel: () => setPreview(undefined),
  });

  const shown = current.filter((card) => !card.hidden);
  const hidden = current.filter((card) => card.hidden);
  const order = shown.map((card) => card.id).join();

  useLayoutEffect(() => {
    if (moved.current === undefined) {
      return;
    }

    const { id, direction } = moved.current;
    const item = grid.current?.querySelector(`[data-card="${id}"]`);
    const same = item?.querySelector<HTMLButtonElement>(`[data-move="${direction}"]`);
    const other = item?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)');
    const target = same?.disabled ? other : same;

    target?.focus();
    moved.current = undefined;
  }, [order]);

  function show(cards: DashboardCard[]): void {
    capture();
    setPreview({ base, cards });
  }

  function save(cards: SavedCard[]): void {
    onChange(cards).catch(() => setPreview(undefined));
  }

  function apply(cards: DashboardCard[]): void {
    show(cards);
    save(cards);
  }

  function change(id: CardId, next: Partial<DashboardCard>): void {
    apply(current.map((card) => (card.id === id ? { ...card, ...next } : card)));
  }

  async function hide(id: CardId): Promise<void> {
    const element = grid.current?.querySelector(`[data-card="${id}"]`);

    if (element) {
      await leave(element);
    }

    change(id, { hidden: true });
  }

  function reset(): void {
    capture();
    setPreview(undefined);
    save([]);
  }

  function step(id: CardId, direction: Direction): void {
    const index = shown.findIndex((card) => card.id === id);
    const target = shown[direction === 'earlier' ? index - 1 : index + 1];

    if (target !== undefined) {
      moved.current = { id, direction };
      apply(moveCard(current, id, target.id));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {isEditing &&
          hidden.map(({ id }) => (
            <Button
              aria-label={`${cards[id].title} 다시 넣기`}
              key={id}
              onClick={() => change(id, { hidden: false })}
              size="sm"
              variant="outline"
            >
              <Plus aria-hidden />
              {cards[id].title}
            </Button>
          ))}

        {isEditing && (
          <Button onClick={reset} size="sm" variant="ghost">
            기본 배치로
          </Button>
        )}

        <Button
          onClick={() => setIsEditing(!isEditing)}
          size="sm"
          variant={isEditing ? 'default' : 'outline'}
        >
          <LayoutGrid aria-hidden />
          {isEditing ? '완료' : '카드 편집'}
        </Button>
      </div>

      <div
        className="relative grid grid-cols-1 gap-4 md:gap-y-6 @xl/main:grid-cols-6 @3xl/main:grid-cols-12"
        ref={grid}
      >
        {shown.map(({ id, size }, index) => {
          const { title, content } = cards[id];
          const sizes = sizesOf(id).map((value) => ({ value, label: SIZE_LABELS[value] }));

          return (
            <section
              aria-label={title}
              className={cn(
                '@container/card flex min-w-0 flex-col gap-2',
                isEditing &&
                  'cursor-grab touch-none rounded-xl border border-dashed p-2 transition-[background-color,border-color,box-shadow] select-none hover:border-ring hover:bg-muted/40 motion-reduce:transition-none',
                dragging === id &&
                  'z-10 cursor-grabbing border-solid border-ring bg-background shadow-2xl hover:bg-background',
                SPANS[size],
              )}
              data-card={id}
              key={id}
              onPointerDown={isEditing ? (event) => start(event, id) : undefined}
            >
              {isEditing && (
                <div className="flex animate-in flex-wrap items-center gap-1 fade-in slide-in-from-top-1 motion-reduce:animate-none">
                  <GripVertical aria-hidden className="size-4 text-muted-foreground" />
                  <span className="mr-auto truncate text-sm font-medium">{title}</span>
                  <Button
                    aria-label={`${title} 앞으로`}
                    data-move="earlier"
                    disabled={index === 0}
                    onClick={() => step(id, 'earlier')}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    aria-label={`${title} 뒤로`}
                    data-move="later"
                    disabled={index === shown.length - 1}
                    onClick={() => step(id, 'later')}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Select
                    aria-label={`${title} 크기`}
                    onValueChange={(value) => change(id, { size: value as CardSize })}
                    options={sizes}
                    value={size}
                  />
                  <Button
                    aria-label={`${title} 숨기기`}
                    onClick={() => void hide(id)}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <EyeOff aria-hidden />
                  </Button>
                </div>
              )}

              <div className="flex-1 *:h-full" inert={isEditing}>
                {content}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
