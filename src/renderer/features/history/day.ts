function startOf(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function dayLabel(startedAt: string, today: Date): string {
  const date = new Date(startedAt);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);

  if (startOf(date) === startOf(today)) {
    return '오늘';
  }

  if (startOf(date) === startOf(yesterday)) {
    return '어제';
  }

  const year = date.getFullYear() === today.getFullYear() ? '' : `${date.getFullYear()}년 `;

  return `${year}${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function groupByDay<Item extends { startedAt: string }>(
  items: readonly Item[],
  today: Date,
): [string, Item[]][] {
  const groups = new Map<string, Item[]>();

  for (const item of items) {
    const label = dayLabel(item.startedAt, today);
    const group = groups.get(label) ?? [];

    group.push(item);
    groups.set(label, group);
  }

  return [...groups];
}
