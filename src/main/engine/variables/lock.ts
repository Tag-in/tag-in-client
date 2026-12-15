const tails = new Map<string, Promise<unknown>>();

export async function serial<Result>(key: string, work: () => Promise<Result>): Promise<Result> {
  const previous = tails.get(key) ?? Promise.resolve();
  const current = previous.then(work, work);
  const tail = current.catch(() => undefined);

  tails.set(key, tail);

  try {
    return await current;
  } finally {
    if (tails.get(key) === tail) {
      tails.delete(key);
    }
  }
}
