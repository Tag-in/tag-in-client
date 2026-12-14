import { useState } from 'react';
import { Button } from '@/components/ui/button';

interface Props {
  label: string;
  onCancel: () => void;
}

export function CancelButton({ label, onCancel }: Props) {
  const [isCancelling, setCancelling] = useState(false);

  function cancel(): void {
    setCancelling(true);
    onCancel();
  }

  return (
    <Button aria-label={label} disabled={isCancelling} onClick={cancel} variant="ghost">
      {isCancelling ? '취소 중' : '취소'}
    </Button>
  );
}
