import { useEffect, useState } from 'react';
import { Check, KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/error';
import { providerOf, providerOfKey, type AgentSettings } from '../../shared/agent/index.ts';
import { refreshAgent, useAgentState } from './agent/agent-store.ts';
import { SettingsCard, SettingsRow } from './settings-card.tsx';

interface RowProps {
  settings: AgentSettings;
}

function KeyRow({ settings }: RowProps) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string>();
  const [isSaving, setSaving] = useState(false);
  const detected = providerOfKey(key);
  const connected = settings.hasKey ? providerOf(settings.provider).label : undefined;

  function save(next: string | null): void {
    setError(undefined);
    setSaving(true);
    window.tagIn
      .configureAgent({ key: next })
      .then(() => setKey(''))
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setSaving(false));
  }

  let description = 'OpenAI, Anthropic, Google Gemini, OpenRouter 키를 넣을 수 있습니다.';

  if (key.trim() !== '') {
    description =
      detected === undefined ? '어느 회사의 키인지 알 수 없습니다.' : `${detected.label} 키입니다.`;
  }

  return (
    <SettingsRow
      description={
        <>
          {connected !== undefined && key.trim() === '' ? (
            <span className="flex items-center gap-1 text-success">
              <Check aria-hidden className="size-3.5" />
              {connected} 키 연결됨
            </span>
          ) : (
            description
          )}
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
          placeholder={connected === undefined ? '키 붙여 넣기' : '새 키로 바꾸기'}
          type="password"
          value={key}
        />
        <Button disabled={isSaving || detected === undefined} type="submit" variant="outline">
          {isSaving ? (
            <Loader2 aria-hidden className="motion-safe:animate-spin" />
          ) : (
            <KeyRound aria-hidden />
          )}
          연결
        </Button>
        {connected !== undefined && (
          <Button
            disabled={isSaving}
            onClick={() => save(null)}
            type="button"
            variant="destructive"
          >
            지우기
          </Button>
        )}
      </form>
    </SettingsRow>
  );
}

function ModelRow({ settings }: RowProps) {
  const [models, setModels] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const { provider, model } = settings;
  const current = model === '' ? providerOf(provider).defaultModel : model;

  useEffect(() => {
    let isCurrent = true;

    window.tagIn
      .agentModels()
      .then((listed) => {
        if (isCurrent) {
          setModels(listed);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isCurrent) {
          setError(`모델 목록을 불러오지 못했습니다. (${errorMessage(reason)})`);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [provider]);

  const names = models.includes(current) ? models : [current, ...models];
  const options = names.map((name) => ({ value: name, label: name }));

  function choose(next: string): void {
    window.tagIn
      .configureAgent({ model: next })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }

  return (
    <SettingsRow
      description={
        error === undefined ? (
          `${providerOf(provider).label}에서 쓸 수 있는 모델입니다.`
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

  return (
    <SettingsCard
      description="내 API 키를 넣으면 그 회사의 AI로 대화합니다. 키는 이 컴퓨터에만 암호화해 저장합니다."
      title="AI 연결"
    >
      <KeyRow settings={settings} />
      {settings.hasKey && <ModelRow key={settings.provider} settings={settings} />}
    </SettingsCard>
  );
}
