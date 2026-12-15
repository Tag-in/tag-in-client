import { useState } from 'react';
import { Loader2 } from 'lucide-react';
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
} from '../../../shared/agent/index.ts';

interface Props {
  settings: AgentSettings;
  disabled: boolean;
  onSaved: () => void;
}

const PROVIDER_OPTIONS = PROVIDERS.map((provider) => ({
  value: provider.id,
  label: provider.label,
}));

export function AgentConnect({ settings, disabled, onSaved }: Props) {
  const [provider, setProvider] = useState<ProviderId>(settings.provider);
  const [model, setModel] = useState(settings.model);
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const info = providerOf(provider);
  const isSavedProvider = settings.provider === provider;
  const hasSavedKey = isSavedProvider && settings.hasKey;
  const needsKey = info.needsKey && !hasSavedKey && key.trim() === '';

  function chooseProvider(next: string): void {
    const chosen = providerOf(next as ProviderId);

    setProvider(chosen.id);
    setModel(settings.provider === chosen.id ? settings.model : chosen.defaultModel);
    setKey('');
    setModels([]);
    setError(undefined);
  }

  async function save(change: { key?: string | null }): Promise<void> {
    setError(undefined);

    try {
      await window.tagIn.configureAgent({ provider, model: model.trim(), ...change });
      setKey('');
      onSaved();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function loadModels(): Promise<void> {
    setLoading(true);
    setError(undefined);

    try {
      const listed = await window.tagIn.agentModels(provider);

      setModels(listed);

      if (listed.length === 0) {
        setError('불러올 수 있는 모델이 없습니다');
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  const keyPlaceholder = hasSavedKey ? '저장된 키가 있습니다. 바꾸려면 새 키 입력' : 'API 키 입력';
  const isRelay = provider === 'tagin-free';

  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        save({ key: key.trim() === '' ? undefined : key.trim() }).catch(() => undefined);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <label className="font-medium" htmlFor="agent-provider">
          AI 선택
        </label>
        <Select
          className="w-full"
          id="agent-provider"
          onValueChange={chooseProvider}
          options={PROVIDER_OPTIONS}
          value={provider}
        />
        <p className="flex items-start gap-2 text-muted-foreground">
          {info.isFree && (
            <Badge className="mt-0.5" variant="secondary">
              무료
            </Badge>
          )}
          <span>{info.description}</span>
        </p>
      </div>

      {info.needsKey && (
        <div className="flex flex-col gap-1.5">
          <label className="font-medium" htmlFor="agent-key">
            API 키
          </label>
          <Input
            autoComplete="off"
            id="agent-key"
            onChange={(event) => setKey(event.target.value)}
            placeholder={keyPlaceholder}
            type="password"
            value={key}
          />
          <p className="text-xs text-muted-foreground">
            키는 이 컴퓨터에만 암호화해 저장하고, 고른 AI 서비스에만 보냅니다.
          </p>
          {hasSavedKey && (
            <Button
              className="self-start"
              disabled={disabled}
              onClick={() => save({ key: null })}
              size="sm"
              type="button"
              variant="destructive"
            >
              저장된 키 지우기
            </Button>
          )}
        </div>
      )}

      {!isRelay && (
        <div className="flex flex-col gap-1.5">
          <label className="font-medium" htmlFor="agent-model">
            모델
          </label>
          <div className="flex gap-2">
            <Input
              id="agent-model"
              list="agent-model-list"
              onChange={(event) => setModel(event.target.value)}
              value={model}
            />
            <Button
              disabled={isLoading || (info.needsKey && !hasSavedKey)}
              onClick={() => loadModels()}
              type="button"
              variant="outline"
            >
              {isLoading && <Loader2 aria-hidden className="motion-safe:animate-spin" />}
              목록 불러오기
            </Button>
          </div>
          <datalist id="agent-model-list">
            {models.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {info.needsKey && !hasSavedKey && (
            <p className="text-xs text-muted-foreground">
              목록은 키를 저장한 뒤 불러올 수 있습니다.
            </p>
          )}
          {models.length > 0 && (
            <p className="text-xs text-muted-foreground">
              모델 {models.length}개를 불러왔습니다. 입력란에서 고르세요.
            </p>
          )}
        </div>
      )}

      {error !== undefined && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}

      <Button className="mt-auto" disabled={disabled || needsKey} type="submit">
        {isRelay ? '이 AI로 대화하기' : '저장하고 대화하기'}
      </Button>
    </form>
  );
}
