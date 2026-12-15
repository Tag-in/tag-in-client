import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import type { ThemeMode } from '../../shared/ipc/index.ts';

const DARK_QUERY = '(prefers-color-scheme: dark)';

export const THEME_CHOICES: { mode: ThemeMode; label: string; Icon: LucideIcon }[] = [
  { mode: 'system', label: '시스템 테마', Icon: Monitor },
  { mode: 'light', label: '밝은 테마', Icon: Sun },
  { mode: 'dark', label: '어두운 테마', Icon: Moon },
];

export function followColorScheme(): void {
  const prefersDark = window.matchMedia(DARK_QUERY);

  function apply() {
    document.documentElement.classList.toggle('dark', prefersDark.matches);
  }

  apply();
  prefersDark.addEventListener('change', apply);
}
