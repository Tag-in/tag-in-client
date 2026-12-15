import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type CSSProperties,
} from 'react';
import { PanelLeft } from 'lucide-react';
import { Slot } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const WIDTH = 'calc(var(--spacing) * 68)';

const WIDTH_ICON = '3rem';

const NARROW_QUERY = '(width < 900px)';

const STORAGE_KEY = 'sidebar-open';

interface SidebarState {
  isOpen: boolean;
  toggle: () => void;
}

const SidebarContext = createContext<SidebarState>({ isOpen: true, toggle: () => undefined });

export function useSidebar(): SidebarState {
  return useContext(SidebarContext);
}

export function SidebarProvider({ className, style, ...props }: ComponentProps<'div'>) {
  const [isWanted, setWanted] = useState(() => localStorage.getItem(STORAGE_KEY) !== 'false');
  const [isNarrow, setNarrow] = useState(() => window.matchMedia(NARROW_QUERY).matches);
  const [isForced, setForced] = useState(false);

  const isOpen = isNarrow ? isForced : isWanted;

  useEffect(() => {
    const narrow = window.matchMedia(NARROW_QUERY);

    function follow(event: MediaQueryListEvent) {
      setNarrow(event.matches);
      setForced(false);
    }

    narrow.addEventListener('change', follow);

    return () => narrow.removeEventListener('change', follow);
  }, []);

  const toggle = useCallback(() => {
    if (isNarrow) {
      setForced((current) => !current);

      return;
    }

    localStorage.setItem(STORAGE_KEY, String(!isWanted));
    setWanted(!isWanted);
  }, [isNarrow, isWanted]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.key === 'b' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggle();
      }
    }

    window.addEventListener('keydown', handleShortcut);

    return () => window.removeEventListener('keydown', handleShortcut);
  }, [toggle]);

  const value = useMemo(() => ({ isOpen, toggle }), [isOpen, toggle]);
  const sizes = { '--sidebar-width': WIDTH, '--sidebar-width-icon': WIDTH_ICON, ...style };

  return (
    <SidebarContext.Provider value={value}>
      <div
        data-slot="sidebar-wrapper"
        className={cn('flex h-screen w-full', className)}
        style={sizes as CSSProperties}
        {...props}
      />
    </SidebarContext.Provider>
  );
}

export function Sidebar({ className, ...props }: ComponentProps<'div'>) {
  const { isOpen } = useSidebar();

  return (
    <div
      data-slot="sidebar"
      data-collapsible={isOpen ? '' : 'icon'}
      className={cn(
        'group flex w-(--sidebar-width) shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-linear data-[collapsible=icon]:w-(--sidebar-width-icon)',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarTrigger({ className, ...props }: ComponentProps<typeof Button>) {
  const { isOpen, toggle } = useSidebar();

  return (
    <Button
      aria-expanded={isOpen}
      aria-label="사이드바 접기"
      className={className}
      onClick={toggle}
      size="icon-sm"
      variant="ghost"
      {...props}
    >
      <PanelLeft aria-hidden />
    </Button>
  );
}

export function SidebarInset({ className, ...props }: ComponentProps<'main'>) {
  const classes = cn('relative flex min-w-0 flex-1 flex-col bg-background', className);

  return <main data-slot="sidebar-inset" className={classes} {...props} />;
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn('flex flex-col gap-2 p-2', className)}
      {...props}
    />
  );
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn('flex flex-col gap-2 p-2', className)}
      {...props}
    />
  );
}

export function SidebarContent({ className, ...props }: ComponentProps<'nav'>) {
  const classes = cn('flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto', className);

  return <nav data-slot="sidebar-content" className={classes} {...props} />;
}

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>) {
  const classes = cn('relative flex w-full min-w-0 flex-col p-2', className);

  return <div data-slot="sidebar-group" className={classes} {...props} />;
}

export function SidebarGroupLabel({ className, ...props }: ComponentProps<'div'>) {
  const classes = cn(
    'flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0',
    className,
  );

  return <div data-slot="sidebar-group-label" className={classes} {...props} />;
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn('flex w-full flex-col gap-1', className)}
      {...props}
    />
  );
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<'li'>) {
  return <li data-slot="sidebar-menu-item" className={cn('relative', className)} {...props} />;
}

export function SidebarMenuBadge({ className, ...props }: ComponentProps<'span'>) {
  const classes = cn(
    'pointer-events-none absolute top-1.5 right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium tabular-nums group-data-[collapsible=icon]:hidden',
    className,
  );

  return <span data-slot="sidebar-menu-badge" className={classes} {...props} />;
}

type MenuButtonProps = ComponentProps<'button'> & { asChild?: boolean; isActive?: boolean };

export function SidebarMenuButton({
  className,
  asChild = false,
  isActive = false,
  ...props
}: MenuButtonProps) {
  const Component = asChild ? Slot.Root : 'button';
  const classes = cn(
    'flex h-8 w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-hidden transition-[width,height,padding] group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:pointer-events-none disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0',
    className,
  );

  return (
    <Component
      data-slot="sidebar-menu-button"
      data-active={isActive}
      className={classes}
      {...props}
    />
  );
}
