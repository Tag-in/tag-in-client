import { useEffect, useState } from 'react';
import type { LoginItem, Preferences } from '../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { THEME_CHOICES } from '@/lib/theme';
import { VIEWS } from './shell/views.ts';

interface Props {
  preferences: Preferences;
  run: (command: () => Promise<void>) => void;
}

const START_VIEW_OPTIONS = VIEWS.map(({ id, label }) => ({ value: id, label }));

export function ThemeSettings({ preferences, run }: Props) {
  function choose(theme: Preferences['theme']): void {
    run(() => window.tagIn.changePreferences({ theme }));
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
      <h2 id="theme-heading">테마</h2>
      <div aria-labelledby="theme-heading" className="flex gap-1" role="group">
        {THEME_CHOICES.map(({ mode, label, Icon }) => (
          <Button
            key={mode}
            aria-pressed={preferences.theme === mode}
            onClick={() => choose(mode)}
            variant={preferences.theme === mode ? 'secondary' : 'ghost'}
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function StartSettings({ preferences, run }: Props) {
  const [loginItem, setLoginItem] = useState<LoginItem>();

  useEffect(() => {
    run(async () => setLoginItem(await window.tagIn.loginItem()));
  }, [run]);

  function changeLoginItem(enabled: boolean): void {
    run(async () => setLoginItem(await window.tagIn.setLoginItem(enabled)));
  }

  function changeStartView(value: string): void {
    const view = VIEWS.find((candidate) => candidate.id === value);

    run(() => window.tagIn.changePreferences({ startView: view?.id }));
  }

  return (
    <>
      <h2 className="border-b border-border px-4 py-3">시작과 창</h2>

      <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div>
          <label htmlFor="login-item">로그인할 때 시작</label>
          {loginItem?.available === false && (
            <p className="text-muted-foreground" id="login-item-reason">
              설치한 앱에서만 켤 수 있습니다.
            </p>
          )}
        </div>
        <Switch
          aria-describedby={loginItem?.available === false ? 'login-item-reason' : undefined}
          checked={loginItem?.enabled ?? false}
          disabled={loginItem?.available !== true}
          id="login-item"
          onCheckedChange={changeLoginItem}
        />
      </div>

      <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <label htmlFor="remember-size">창 크기 기억</label>
        <Switch
          checked={preferences.rememberWindowSize}
          id="remember-size"
          onCheckedChange={(rememberWindowSize) =>
            run(() => window.tagIn.changePreferences({ rememberWindowSize }))
          }
        />
      </div>

      <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <label htmlFor="start-view">시작 화면</label>
        <Select
          id="start-view"
          onValueChange={changeStartView}
          options={START_VIEW_OPTIONS}
          value={preferences.startView}
        />
      </div>
    </>
  );
}
