import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Badge({ className, ...props }: ComponentProps<'span'>) {
  const classes = cn(
    'inline-flex h-5 items-center gap-1 rounded-full border border-border px-2 text-xs font-medium whitespace-nowrap [&>svg]:size-3',
    className,
  );

  return <span data-slot="badge" className={classes} {...props} />;
}
