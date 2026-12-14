import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table data-slot="table" className={cn('w-full text-left', className)} {...props} />;
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  const classes = cn('border-b border-border text-xs text-muted-foreground', className);

  return <thead data-slot="table-header" className={classes} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  const classes = cn('border-b border-border', className);

  return <tr data-slot="table-row" className={classes} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  const classes = cn('h-8 px-3 font-medium first:pl-4', className);

  return <th data-slot="table-head" className={classes} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  const classes = cn('h-9 px-3 py-1 first:pl-4', className);

  return <td data-slot="table-cell" className={classes} {...props} />;
}
