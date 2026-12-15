import { LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Status } from './status.ts';

export function StatusBadge({ status: { label, Icon, color } }: { status: Status }) {
  const spin = Icon === LoaderCircle ? 'motion-safe:animate-spin' : undefined;

  return (
    <Badge className={color} variant="outline">
      <Icon aria-hidden className={cn(spin)} />
      {label}
    </Badge>
  );
}
