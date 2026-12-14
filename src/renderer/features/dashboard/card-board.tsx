import { ArrowDown, ArrowUp, EyeOff, GripVertical, LayoutGrid, Plus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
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

const DRAG_TYPE = 'application/x-tag-in-card';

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
  onChange: (layout: SavedCard[]) => void;
}

export function CardBoard({ cards, layout, onChange }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef<{ id: CardId; direction: Direction }>(undefined);

  const shown = layout.filter((card) => !card.hidden);
  const hidden = layout.filter((card) => card.hidden);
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

  function change(id: CardId, next: Partial<SavedCard>): void {
    onChange(layout.map((card) => (card.id === id ? { ...card, ...next } : card)));
  }

  function step(id: CardId, direction: Direction): void {
    const index = shown.findIndex((card) => card.id === id);
    const target = shown[direction === 'earlier' ? index - 1 : index + 1];

    if (target !== undefined) {
      moved.current = { id, direction };
      onChange(moveCard(layout, id, target.id));
    }
  }

  function allowDrop(event: DragEvent): void {
    if (isEditing && event.dataTransfer.types.includes(DRAG_TYPE)) {
      event.preventDefault();
    }
  }

  function drop(event: DragEvent, targetId: CardId): void {
    const draggedId = event.dataTransfer.getData(DRAG_TYPE);
    const dragged = shown.find((card) => card.id === draggedId);

    if (isEditing && dragged !== undefined && dragged.id !== targetId) {
      event.preventDefault();
      onChange(moveCard(layout, dragged.id, targetId));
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
          <Button onClick={() => onChange([])} size="sm" variant="ghost">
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
        className="grid grid-cols-1 gap-4 md:gap-y-6 @xl/main:grid-cols-6 @3xl/main:grid-cols-12"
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
                isEditing && 'cursor-grab rounded-xl border border-dashed p-2',
                SPANS[size],
              )}
              data-card={id}
              draggable={isEditing}
              key={id}
              onDragOver={allowDrop}
              onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, id)}
              onDrop={(event) => drop(event, id)}
            >
              {isEditing && (
                <div className="flex flex-wrap items-center gap-1">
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
                    onClick={() => change(id, { hidden: true })}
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
