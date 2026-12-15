function ignore(): void {}

export function createWorkLock() {
  let exclusiveTail: Promise<unknown> = Promise.resolve();

  const sharedTasks = new Set<Promise<void>>();

  return {
    shared<Result>(task: () => Promise<Result>): Promise<Result> {
      const result = exclusiveTail.then(task);
      const settled = result.then(ignore, ignore);

      sharedTasks.add(settled);
      settled.then(() => sharedTasks.delete(settled));

      return result;
    },

    exclusive<Result>(task: () => Promise<Result>): Promise<Result> {
      const earlier = [...sharedTasks];
      const result = exclusiveTail.then(async () => {
        await Promise.all(earlier);

        return task();
      });

      exclusiveTail = result.then(ignore, ignore);

      return result;
    },
  };
}
