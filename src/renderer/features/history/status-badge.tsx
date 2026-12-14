import { Badge } from '@/components/ui/badge';
import type { Status } from './status.ts';

export function StatusBadge({ status: { label, Icon, color } }: { status: Status }) {
  return (
    <Badge className={color} variant="outline">
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}
