import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { LoginItem, Preferences, ThemeMode } from '../../shared/ipc/index.ts';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { THEME_CHOICES } from '@/lib/theme';
import { SettingsCard, SettingsRow } from './settings-card.tsx';
import { VIEWS } from './shell/views.ts';

interface Props {
  preferences: Preferences;
  run: (command: () => Promise<void>) => void;
}

const START_VIEW_OPTIONS = VIEWS.map(({ id, label }) => ({ value: id, label }));

function ThemePane({ scope }: { scope: 'light' | 'dark' }) {
  return (
    <span className={`${scope} flex flex-1 bg-background`}>
      <span className="w-1/4 bg-muted" />
      <span className="flex flex-1 flex-col gap-1.5 p-2">
        <span className="h-1.5 w-1/2 rounded-full bg-foreground" />
        <span className="h-1.5 rounded-full bg-muted" />
        <span className="h-1.5 rounded-full bg-muted" />
      </span>
    </span>
  );
}

function ThemePreview({ mode }: { mode: ThemeMode }) {
  return (
    <span aria-hidden className="flex h-18 overflow-hidden rounded-lg ring-1 ring-foreground/10">
      {mode !== 'dark' && <ThemePane scope="light" />}
      {mode !== 'light' && <ThemePane scope="dark" />}
    </span>
  );
}

export function ThemeSettings({ preferences, run }: Props) {
  function choose(theme: Preferences['theme']): void {
    run(() => window.tagIn.changePreferences({ theme }));
  }

  function changeStartView(value: string): void {
    const view = VIEWS.find((candidate) => candidate.id === value);

    run(() => window.tagIn.changePreferences({ startView: view?.id }));
  }

  return (
    <SettingsCard description="앱의 색과 처음 열리는 화면을 정합니다." title="화면">
      <div aria-label="테마" className="grid grid-cols-3 gap-3 px-4 pb-4" role="group">
        {THEME_CHOICES.map(({ mode, label, Icon }) => (
          <button
            aria-pressed={preferences.theme === mode}
            className="rounded-xl border border-border p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary motion-safe:transition-[border-color,box-shadow]"
            key={mode}
            onClick={() => choose(mode)}
            type="button"
          >
            <ThemePreview mode={mode} />
            <span className="flex items-center gap-1.5 px-1 pt-2 pb-0.5 font-medium">
              <Icon aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{label}</span>
              {preferences.theme === mode && (
                <Check aria-hidden className="ml-auto size-4 shrink-0" />
              )}
            </span>
          </button>
        ))}
      </div>

      <SettingsRow
        description="앱을 열면 가장 먼저 보이는 화면입니다."
        title={<label htmlFor="start-view">시작 화면</label>}
      >
        <Select
          id="start-view"
          onValueChange={changeStartView}
          options={START_VIEW_OPTIONS}
          value={preferences.startView}
        />
      </SettingsRow>
    </SettingsCard>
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

  const isUnavailable = loginItem?.available === false;

  return (
    <SettingsCard description="앱을 언제 켜고 창을 어떻게 열지 정합니다." title="시작과 창">
      <SettingsRow
        description={
          <span id="login-item-description">
            {isUnavailable
              ? '설치한 앱에서만 켤 수 있습니다.'
              : '컴퓨터에 로그인하면 자동으로 켜져 폴더를 감시합니다.'}
          </span>
        }
        title={<label htmlFor="login-item">로그인할 때 시작</label>}
      >
        <Switch
          aria-describedby="login-item-description"
          checked={loginItem?.enabled ?? false}
          disabled={loginItem?.available !== true}
          id="login-item"
          onCheckedChange={changeLoginItem}
        />
      </SettingsRow>

      <SettingsRow
        description="마지막으로 쓴 창 크기로 다시 엽니다."
        title={<label htmlFor="remember-size">창 크기 기억</label>}
      >
        <Switch
          checked={preferences.rememberWindowSize}
          id="remember-size"
          onCheckedChange={(rememberWindowSize) =>
            run(() => window.tagIn.changePreferences({ rememberWindowSize }))
          }
        />
      </SettingsRow>
    </SettingsCard>
  );
}
