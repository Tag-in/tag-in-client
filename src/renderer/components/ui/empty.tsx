import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Empty({ className, ...props }: ComponentProps<'div'>) {
  const classes = cn(
    'flex flex-col items-center gap-2 px-4 py-12 text-center text-muted-foreground [&>svg]:size-6',
    className,
  );

  return <div data-slot="empty" className={classes} {...props} />;
}
