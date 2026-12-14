import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface Props {
  isNarrow: boolean;
  isOpen: boolean;
  onClose: () => void;
  onReturnFocus: () => void;
  children: ReactNode;
}

export function NodeInspector({ isNarrow, isOpen, onClose, onReturnFocus, children }: Props) {
  if (isNarrow) {
    return (
      <Dialog onOpenChange={(open) => !open && onClose()} open={isOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="top-0 right-0 left-auto block h-full w-90 max-w-full translate-x-0 translate-y-0 overflow-y-auto rounded-none p-0 duration-200 sm:max-w-90 data-open:zoom-in-100 data-open:slide-in-from-right-8 data-closed:zoom-out-100 data-closed:slide-out-to-right-8 motion-reduce:animate-none"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onReturnFocus();
          }}
          onOpenAutoFocus={(event) => {
            const content = event.currentTarget as HTMLElement;
            const heading = content.querySelector<HTMLElement>('[data-node-heading]');

            event.preventDefault();
            heading?.focus();
          }}
          showCloseButton={false}
        >
          <DialogTitle className="sr-only">노드 옵션</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <aside
      aria-label="옵션"
      className={cn(
        'shrink-0 overflow-hidden bg-card duration-200 ease-out motion-reduce:transition-none',
        isOpen
          ? 'visible w-90 border-l transition-[width]'
          : 'invisible w-0 transition-[width,visibility]',
      )}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          onClose();
          onReturnFocus();
        }
      }}
    >
      <div className="h-full w-90 overflow-y-auto">{children}</div>
    </aside>
  );
}
