import type { ComponentProps } from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  const classes = cn(
    'inline-flex h-4.5 w-8 shrink-0 items-center rounded-full border border-input bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary',
    className,
  );

  return (
    <SwitchPrimitive.Root data-slot="switch" className={classes} {...props}>
      <SwitchPrimitive.Thumb className="pointer-events-none block size-3.5 translate-x-px rounded-full bg-muted-foreground transition-transform duration-150 motion-reduce:transition-none data-[state=checked]:translate-x-3.5 data-[state=checked]:bg-primary-foreground" />
    </SwitchPrimitive.Root>
  );
}
