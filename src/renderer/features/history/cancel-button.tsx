import { useState } from 'react';
import { Button } from '@/components/ui/button';

interface Props {
  label: string;
  onCancel: () => void;
  running?: boolean;
}

export function CancelButton({ label, onCancel, running = false }: Props) {
  const [isCancelling, setCancelling] = useState(false);

  function cancel(): void {
    setCancelling(true);
    onCancel();
  }

  const verb = running ? '정지' : '취소';

  return (
    <Button aria-label={label} disabled={isCancelling} onClick={cancel} variant="ghost">
      {isCancelling ? `${verb} 중` : verb}
    </Button>
  );
}
