import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

const THEMES: readonly Theme[] = ['light', 'dark', 'system'];

function storedTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);

  return THEMES.find((theme) => theme === stored) ?? 'system';
}

export function useTheme() {
  const [theme, setTheme] = useState(storedTheme);

  useEffect(() => {
    const prefersDark = window.matchMedia(DARK_QUERY);

    function apply() {
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark.matches);

      document.documentElement.classList.toggle('dark', isDark);
    }

    apply();
    prefersDark.addEventListener('change', apply);

    return () => prefersDark.removeEventListener('change', apply);
  }, [theme]);

  function cycle(): void {
    const index = THEMES.indexOf(theme);
    const next = THEMES[(index + 1) % THEMES.length];

    localStorage.setItem(STORAGE_KEY, next);
    setTheme(next);
  }

  return { theme, cycle };
}
