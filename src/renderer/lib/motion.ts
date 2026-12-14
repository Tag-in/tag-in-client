const LEAVE_MS = 150;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
