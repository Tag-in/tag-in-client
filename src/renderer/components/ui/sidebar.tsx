import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Sidebar({ className, ...props }: ComponentProps<'nav'>) {
  const classes = cn(
    'flex w-44 shrink-0 flex-col overflow-y-auto border-r border-border',
    className,
  );

  return <nav data-slot="sidebar" className={classes} {...props} />;
}

export function SidebarGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div data-slot="sidebar-group" className="flex flex-col gap-0.5 border-b border-border p-2">
      <p className="flex h-7 items-center px-2 text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

export function SidebarItem({ className, ...props }: ComponentProps<'button'>) {
  const classes = cn(
    'flex h-8 items-center gap-2 rounded-md px-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-accent aria-[current=page]:font-medium [&>svg]:size-4',
    className,
  );

  return <button data-slot="sidebar-item" type="button" className={classes} {...props} />;
}
