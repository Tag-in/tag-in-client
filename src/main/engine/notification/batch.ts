export function createBatcher<Item>(
  flush: (items: Item[]) => void,
  delayMs: number,
): (item: Item) => void {
  let items: Item[] = [];

  return (item) => {
    items.push(item);

    if (items.length > 1) {
      return;
    }

    setTimeout(() => {
      const batch = items;

      items = [];
      flush(batch);
    }, delayMs);
  };
}
