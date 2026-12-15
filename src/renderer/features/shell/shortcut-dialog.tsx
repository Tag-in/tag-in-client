import { useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { IS_MAC } from '@/lib/platform';
import { helpKeys, shortcutGroups } from './shortcut-list.ts';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function useHelpHotkey(toggle: () => void): void {
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const hasModifier = IS_MAC ? event.metaKey : event.ctrlKey;

      if (hasModifier && event.key === '/') {
        event.preventDefault();
        toggle();
      }
    }

    window.addEventListener('keydown', handleShortcut);

    return () => window.removeEventListener('keydown', handleShortcut);
  }, [toggle]);
}

export function ShortcutDialog({ open, onOpenChange }: Props) {
  const groups = shortcutGroups(IS_MAC);

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>단축키</DialogTitle>
          <DialogDescription>
            {helpKeys(IS_MAC)}로 이 안내를 열고 닫을 수 있습니다. 글자를 입력하는 칸에서는 편집
            단축키가 그 칸의 글자에 적용됩니다.
          </DialogDescription>
        </DialogHeader>

        {groups.map((group) => (
          <section key={group.title}>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{group.title}</h3>
            <dl className="divide-y divide-border rounded-md border border-border">
              {group.rows.map((row) => (
                <div className="flex items-center justify-between px-3 py-2" key={row.action}>
                  <dt>{row.action}</dt>
                  <dd>
                    <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs">
                      {row.keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
