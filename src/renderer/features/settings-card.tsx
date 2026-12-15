import type { ReactNode } from 'react';

interface CardProps {
  title: string;
  description: string;
  action?: ReactNode;
  children?: ReactNode;
}

interface RowProps {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}

export function SettingsCard({ title, description, action, children }: CardProps) {
  return (
    <section className="rounded-xl bg-card ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-60 flex-1">
          <h2 className="text-base font-medium">{title}</h2>
          <p className="text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function SettingsRow({ title, description, children }: RowProps) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        {description !== undefined && <div className="text-muted-foreground">{description}</div>}
      </div>
      {children}
    </div>
  );
}

export function SettingsEmpty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-border px-4 py-6 text-center text-muted-foreground">
      <p className="font-medium text-foreground">{title}</p>
      <p>{children}</p>
    </div>
  );
}
