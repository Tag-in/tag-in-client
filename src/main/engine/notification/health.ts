export interface NotificationHealth {
  failed(reason: string): void;
  shown(): void;
}

export function createNotificationHealth(
  onChange: (problem: string | undefined) => void,
): NotificationHealth {
  let problem: string | undefined;

  function change(next: string | undefined): void {
    if (next === problem) {
      return;
    }

    problem = next;
    onChange(next);
  }

  return {
    failed: (reason) => change(reason),
    shown: () => change(undefined),
  };
}
