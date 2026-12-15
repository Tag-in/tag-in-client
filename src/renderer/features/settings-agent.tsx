import { useEffect, useState } from 'react';
import { Check, KeyRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/error';
import {
  PROVIDERS,
  providerOf,
  type AgentSettings,
  type ProviderId,
} from '../../shared/agent/index.ts';
import { refreshAgent, useAgentState } from './agent/agent-store.ts';
import { SettingsCard, SettingsRow } from './settings-card.tsx';

interface ConnectionProps {
  settings: AgentSettings;
}

function ProviderChoice({ settings }: ConnectionProps) {
  const [error, setError] = useState<string>();

  function choose(provider: ProviderId): void {
    const model = providerOf(provider).defaultModel;

    setError(undefined);
    window.tagIn
      .configureAgent({ provider, model })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }

  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      <div aria-label="쓸 AI" className="grid gap-3 sm:grid-cols-2" role="group">
        {PROVIDERS.map(({ id, label, description, isFree }) => (
          <button
            aria-pressed={settings.provider === id}
            className="flex flex-col gap-1 rounded-xl border border-border p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary motion-safe:transition-[border-color,box-shadow]"
            key={id}
            onClick={() => choose(id)}
            type="button"
          >
            <span className="flex items-center gap-2 font-medium">
              {label}
              {isFree && <Badge variant="secondary">무료</Badge>}
              {settings.provider === id && (
                <Check aria-hidden className="ml-auto size-4 shrink-0" />
              )}
            </span>
            <span className="text-muted-foreground">{description}</span>
          </button>
        ))}
      </div>
      {error !== undefined && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function KeyRow({ settings }: ConnectionProps) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string>();
  const { provider, model, hasKey } = settings;

  function save(next: string | null): void {
    setError(undefined);
    window.tagIn
      .configureAgent({ provider, model, key: next })
      .then(() => setKey(''))
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }

  const status = hasKey ? (
    <span className="flex items-center gap-1 text-success">
      <Check aria-hidden className="size-3.5" />
      저장됨
    </span>
  ) : (
    <span className="text-warning">키를 넣어야 대화할 수 있습니다</span>
  );

  return (
    <SettingsRow
      description={
        <>
          {status} · 키는 이 컴퓨터에만 암호화해 저장하고, 고른 AI 서비스에만 보냅니다.
          {error !== undefined && (
            <span role="alert" className="block text-destructive">
              {error}
            </span>
          )}
        </>
      }
      title="API 키"
    >
      <form
        className="flex shrink-0 items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          save(key.trim());
        }}
      >
        <label className="sr-only" htmlFor="agent-key">
          API 키
        </label>
        <Input
          autoComplete="off"
          className="w-56"
          id="agent-key"
          onChange={(event) => setKey(event.target.value)}
          placeholder={hasKey ? '새 키로 바꾸기' : '키 붙여 넣기'}
          type="password"
          value={key}
        />
        <Button disabled={key.trim() === ''} type="submit" variant="outline">
          <KeyRound aria-hidden />
          저장
        </Button>
        {hasKey && (
          <Button onClick={() => save(null)} type="button" variant="destructive">
            지우기
          </Button>
        )}
      </form>
    </SettingsRow>
  );
}

function ModelRow({ settings }: ConnectionProps) {
  const [models, setModels] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const { provider, model, hasKey } = settings;
  const current = model === '' ? providerOf(provider).defaultModel : model;

  useEffect(() => {
    if (!hasKey) {
      return;
    }

    let isCurrent = true;

    window.tagIn
      .agentModels(provider)
      .then((listed) => {
        if (isCurrent) {
          setModels(listed);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isCurrent) {
          setError(
            `모델 목록을 불러오지 못했습니다. 키를 확인해 주세요. (${errorMessage(reason)})`,
          );
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [provider, hasKey]);

  const names = models.includes(current) ? models : [current, ...models];
  const options = names.map((name) => ({ value: name, label: name }));

  function choose(next: string): void {
    window.tagIn
      .configureAgent({ provider, model: next })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }

  return (
    <SettingsRow
      description={
        error === undefined ? (
          '키를 저장하면 쓸 수 있는 모델 목록을 불러옵니다.'
        ) : (
          <span role="alert" className="text-destructive">
            {error}
          </span>
        )
      }
      title="모델"
    >
      <Select
        aria-label="모델"
        className="w-56"
        onValueChange={choose}
        options={options}
        value={current}
      />
    </SettingsRow>
  );
}

export function AgentSettingsPanel() {
  const state = useAgentState();
  const [error, setError] = useState<string>();

  useEffect(() => {
    refreshAgent().catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  if (state === undefined) {
    return (
      <p className={error === undefined ? 'text-muted-foreground' : 'text-destructive'}>
        {error ?? '불러오는 중'}
      </p>
    );
  }

  const { settings } = state;
  const isPaid = providerOf(settings.provider).needsKey;

  return (
    <SettingsCard
      description="AI 도우미가 쓸 AI를 고릅니다. 내 API 키가 없으면 기본 무료 AI를 씁니다."
      title="AI 연결"
    >
      <ProviderChoice settings={settings} />
      {isPaid && <KeyRow key={settings.provider} settings={settings} />}
      {isPaid && <ModelRow key={`${settings.provider}-model`} settings={settings} />}
    </SettingsCard>
  );
}
