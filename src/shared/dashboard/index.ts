export const CARD_SIZES = ['small', 'medium', 'wide'] as const;

export type CardSize = (typeof CARD_SIZES)[number];

export const DEFAULT_LAYOUT = [
  { id: 'metrics', size: 'wide', minimum: 'medium' },
  { id: 'trend', size: 'wide', minimum: 'medium' },
  { id: 'attention', size: 'medium', minimum: 'small' },
  { id: 'pipelines', size: 'medium', minimum: 'small' },
  { id: 'queue', size: 'wide', minimum: 'medium' },
  { id: 'byPipeline', size: 'medium', minimum: 'small' },
  { id: 'byOperation', size: 'medium', minimum: 'small' },
  { id: 'byExtension', size: 'medium', minimum: 'small' },
  { id: 'byHour', size: 'medium', minimum: 'small' },
  { id: 'recent', size: 'wide', minimum: 'medium' },
  { id: 'system', size: 'wide', minimum: 'small' },
] as const;

export type CardId = (typeof DEFAULT_LAYOUT)[number]['id'];

export interface SavedCard {
  id: string;
  size: CardSize;
  hidden: boolean;
}

export interface DashboardCard extends SavedCard {
  id: CardId;
}

export function sizesOf(id: CardId): CardSize[] {
  const card = DEFAULT_LAYOUT.find((candidate) => candidate.id === id)!;

  return CARD_SIZES.slice(CARD_SIZES.indexOf(card.minimum));
}

export function completeLayout(saved: readonly SavedCard[]): DashboardCard[] {
  const layout: DashboardCard[] = [];
  const used = new Set<string>();

  for (const { id, size, hidden } of saved) {
    const card = DEFAULT_LAYOUT.find((candidate) => candidate.id === id);

    if (card === undefined || used.has(id)) {
      continue;
    }

    const isAllowed = sizesOf(card.id).includes(size);

    used.add(id);
    layout.push({ id: card.id, size: isAllowed ? size : card.size, hidden });
  }

  for (const { id, size } of DEFAULT_LAYOUT) {
    if (!used.has(id)) {
      layout.push({ id, size, hidden: false });
    }
  }

  return layout;
}

export function moveCard(
  layout: readonly DashboardCard[],
  id: CardId,
  targetId: CardId,
): DashboardCard[] {
  const from = layout.findIndex((card) => card.id === id);
  const to = layout.findIndex((card) => card.id === targetId);
  const next = [...layout];

  if (from === -1 || to === -1) {
    return next;
  }

  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);

  return next;
}
