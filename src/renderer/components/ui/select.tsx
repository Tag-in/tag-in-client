import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Select({ className, ...props }: ComponentProps<'select'>) {
  const classes = cn(
    'h-8 min-w-0 rounded-md border border-input bg-background px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring',
    className,
  );

  return <select data-slot="select" className={classes} {...props} />;
}
