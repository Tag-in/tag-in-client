import type { ComponentProps } from 'react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export const DropdownMenu = MenuPrimitive.Root;

export const DropdownMenuTrigger = MenuPrimitive.Trigger;

export function DropdownMenuContent({
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.Content>) {
  const classes = cn(
    'z-50 min-w-40 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md',
    className,
  );

  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content align="end" sideOffset={4} className={classes} {...props} />
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.Item>) {
  const classes = cn(
    'flex h-7 cursor-default items-center gap-2 rounded-sm px-2 text-sm outline-none select-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground',
    className,
  );

  return <MenuPrimitive.Item className={classes} {...props} />;
}
