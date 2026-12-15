import { NODE_TYPES } from '../../../shared/pipeline/index.ts';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { NODE_DESCRIPTIONS, NODE_ICONS } from './node-style.ts';

const CHOICES = Object.entries(NODE_TYPES).filter(([, nodeType]) => !nodeType.trigger);

interface Props {
  isOpen: boolean;
  after?: string;
  onClose: () => void;
  onPick: (type: string) => void;
  onCloseAutoFocus: (event: Event) => void;
}

export function AddNodeDialog({ isOpen, after, onClose, onPick, onCloseAutoFocus }: Props) {
  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open={isOpen}>
      <DialogContent className="sm:max-w-xl" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>노드 추가</DialogTitle>
          <DialogDescription>
            {after === undefined ? '추가할 단계를 고릅니다.' : `${after} 뒤에 연결합니다.`}
          </DialogDescription>
        </DialogHeader>

        <div className="grid max-h-[60vh] gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
          {CHOICES.map(([type, { label }]) => {
            const Icon = NODE_ICONS[type];

            return (
              <button
                key={type}
                className="flex items-start gap-3 rounded-lg bg-card p-3 text-left ring-1 ring-foreground/10 transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                onClick={() => onPick(type)}
                type="button"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Icon aria-hidden className="size-4" />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{label}</span>
                  <span className="text-xs text-muted-foreground">{NODE_DESCRIPTIONS[type]}</span>
                </span>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
