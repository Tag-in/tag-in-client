import type { ReactNode } from 'react';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children}
    </div>
  );
}
