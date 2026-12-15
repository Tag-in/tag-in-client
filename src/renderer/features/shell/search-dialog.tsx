import { useEffect, useState } from 'react';
import { Search, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { IS_MAC } from '@/lib/platform';
import { searchKeys } from './shortcut-list.ts';
import { VIEWS, type View } from './views.ts';

interface Props {
  pipelines: { id: string; name: string }[];
  onOpenView: (view: View) => void;
  onEdit: (id: string) => void;
}

const SHORTCUT = searchKeys(IS_MAC);

export function SearchDialog({ pipelines, onOpenView, onEdit }: Props) {
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.key === 'j' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }

    window.addEventListener('keydown', handleShortcut);

    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  function choose(action: () => void): void {
    setOpen(false);
    action();
  }

  return (
    <>
      <Button
        className="px-1 font-normal text-muted-foreground hover:bg-transparent"
        onClick={() => setOpen(true)}
        variant="ghost"
      >
        <Search aria-hidden />
        검색
        <kbd className="rounded border bg-muted px-1.5 text-[10px] font-medium">{SHORTCUT}</kbd>
      </Button>
      <CommandDialog
        description="화면과 파이프라인을 검색합니다"
        onOpenChange={setOpen}
        open={isOpen}
        title="검색"
      >
        <Command>
          <CommandInput placeholder="화면이나 파이프라인 검색" />
          <CommandList>
            <CommandEmpty>결과가 없습니다.</CommandEmpty>
            <CommandGroup heading="화면">
              {VIEWS.map(({ id, label, Icon }) => (
                <CommandItem key={id} onSelect={() => choose(() => onOpenView(id))}>
                  <Icon aria-hidden />
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
            {pipelines.length > 0 && (
              <CommandGroup heading="파이프라인">
                {pipelines.map(({ id, name }) => (
                  <CommandItem
                    key={id}
                    onSelect={() => choose(() => onEdit(id))}
                    value={`${name} ${id}`}
                  >
                    <Workflow aria-hidden />
                    {name}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
