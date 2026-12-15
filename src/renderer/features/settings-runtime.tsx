import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import type { Preferences } from '../../shared/ipc/index.ts';
import {
  DEFAULT_RUNTIME,
  LIST_TEXT_LIMIT,
  NUMBER_RANGES,
  type RuntimeListKey,
  type RuntimeNumberKey,
} from '../../shared/runtime/index.ts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SettingsCard, SettingsRow } from './settings-card.tsx';

interface Props {
  preferences: Preferences;
  run: (command: () => Promise<void>) => void;
}

interface NumberField {
  key: RuntimeNumberKey;
  id: string;
  title: string;
  description: string;
  unit: string;
}

interface ListField {
  key: RuntimeListKey;
  id: string;
  title: string;
  description: string;
  placeholder: string;
  prefix: string;
}

const NUMBER_FIELDS: NumberField[] = [
  {
    key: 'stableMs',
    id: 'stable-ms',
    title: '파일 완료 판단 시간',
    description: '파일 크기와 수정 시각이 이 시간 동안 변하지 않으면 다 받은 파일로 봅니다.',
    unit: 'ms',
  },
  {
    key: 'runLimit',
    id: 'run-limit',
    title: '10분당 실행 수',
    description: '한 파이프라인이 10분 안에 이 수를 넘기면 감시를 멈추고 알립니다.',
    unit: '회',
  },
  {
    key: 'heavyLimit',
    id: 'heavy-limit',
    title: '무거운 작업 동시 실행 수',
    description:
      '압축, 압축 풀기, 이미지·인코딩 변환, 중복 검사, 명령을 동시에 실행하는 최대 수입니다. 가벼운 작업은 이 수와 상관없이 함께 진행됩니다.',
    unit: '개',
  },
  {
    key: 'lockRetries',
    id: 'lock-retries',
    title: '파일 잠금 재시도',
    description:
      '다른 프로그램이 파일을 쓰고 있을 때 0.1초부터 두 배씩 늘려 다시 시도하는 횟수입니다.',
    unit: '회',
  },
  {
    key: 'zipEntryLimit',
    id: 'zip-entries',
    title: 'ZIP 항목 수 한도',
    description: '이보다 항목이 많은 ZIP은 풀지 않습니다.',
    unit: '개',
  },
  {
    key: 'zipSizeLimitGb',
    id: 'zip-size',
    title: 'ZIP 풀린 크기 한도',
    description: '풀었을 때 크기가 이보다 큰 ZIP은 풀지 않습니다.',
    unit: 'GB',
  },
  {
    key: 'previewLimit',
    id: 'preview-limit',
    title: '미리보기 파일 수',
    description: '미리보기에서 한 번에 계산해 보여 주는 파일의 최대 수입니다.',
    unit: '개',
  },
  {
    key: 'gateFailBlock',
    id: 'gate-fail-block',
    title: '저장 차단: 실패 비율',
    description: '시험한 파일 중 이 비율 이상이 실패하면 저장을 막습니다.',
    unit: '%',
  },
  {
    key: 'gateFailWarn',
    id: 'gate-fail-warn',
    title: '저장 주의: 실패 비율',
    description: '시험한 파일 중 이 비율 이상이 실패하면 저장 전에 알립니다.',
    unit: '%',
  },
  {
    key: 'gateTrashBlock',
    id: 'gate-trash-block',
    title: '저장 차단: 휴지통 비율',
    description: '시험한 파일 중 이 비율 이상이 휴지통으로 가면 저장을 막습니다.',
    unit: '%',
  },
  {
    key: 'gateTrashWarn',
    id: 'gate-trash-warn',
    title: '저장 주의: 휴지통 비율',
    description: '시험한 파일 중 이 비율 이상이 휴지통으로 가면 저장 전에 알립니다.',
    unit: '%',
  },
  {
    key: 'gateUnchangedWarn',
    id: 'gate-unchanged-warn',
    title: '저장 주의: 변화 없음 비율',
    description: '시험한 파일 중 이 비율 이상이 아무 변화 없이 끝나면 저장 전에 알립니다.',
    unit: '%',
  },
  {
    key: 'gateCollisionWarn',
    id: 'gate-collision-warn',
    title: '저장 주의: 이름 충돌 비율',
    description: '시험한 파일 중 이 비율 이상이 이름이 겹쳐 번호가 붙으면 저장 전에 알립니다.',
    unit: '%',
  },
  {
    key: 'gateSeconds',
    id: 'gate-seconds',
    title: '저장 전 시험 시간 한도',
    description: '저장 전 시험이 이 시간을 넘기면 저장을 막습니다.',
    unit: '초',
  },
];

const LIST_FIELDS: ListField[] = [
  {
    key: 'extraTemporaryExtensions',
    id: 'temporary-extensions',
    title: '임시 파일 확장자 추가',
    description:
      '.crdownload, .download, .part, .tmp는 항상 제외합니다. 더 제외할 확장자를 적습니다.',
    placeholder: '.bak',
    prefix: '.',
  },
  {
    key: 'extraIgnoredNames',
    id: 'ignored-names',
    title: '무시할 파일 이름 추가',
    description:
      '.DS_Store, desktop.ini, Thumbs.db, ._로 시작하는 파일은 항상 제외합니다. 이름 전체를 적습니다.',
    placeholder: 'thumbs.bak',
    prefix: '',
  },
];

function NumberRow({
  field,
  preferences,
  run,
}: Props & {
  field: NumberField;
}) {
  const { key, id, title, description, unit } = field;
  const { min, max } = NUMBER_RANGES[key];
  const saved = preferences.execution[key];
  const [draft, setDraft] = useState(String(saved));
  const value = Number(draft);
  const isValid = draft.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;

  useEffect(() => {
    setDraft(String(saved));
  }, [saved]);

  function commit(): void {
    if (!isValid) {
      setDraft(String(saved));

      return;
    }

    if (value !== saved) {
      run(() => window.tagIn.changePreferences({ execution: { [key]: value } }));
    }
  }

  return (
    <SettingsRow
      description={
        <span id={`${id}-description`}>
          {description} ({min.toLocaleString()}~{max.toLocaleString()}
          {unit}, 기본 {DEFAULT_RUNTIME[key].toLocaleString()}
          {unit})
        </span>
      }
      title={<label htmlFor={id}>{title}</label>}
    >
      <span className="flex shrink-0 items-center gap-2">
        <Input
          aria-describedby={`${id}-description`}
          aria-invalid={!isValid}
          className="w-28 text-right tabular-nums"
          id={id}
          inputMode="numeric"
          onBlur={commit}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            }
          }}
          value={draft}
        />
        <span className="w-7 text-muted-foreground">{unit}</span>
      </span>
    </SettingsRow>
  );
}

function ListRow({
  field,
  preferences,
  run,
}: Props & {
  field: ListField;
}) {
  const { key, id, title, description, placeholder, prefix } = field;
  const items = preferences.execution[key];
  const [draft, setDraft] = useState('');

  function change(next: string[]): void {
    run(() => window.tagIn.changePreferences({ execution: { [key]: next } }));
  }

  function add(event: FormEvent): void {
    event.preventDefault();

    const trimmed = draft.trim().toLowerCase();
    const item = trimmed.startsWith(prefix) ? trimmed : `${prefix}${trimmed}`;
    const isValid = trimmed !== '' && item.length <= LIST_TEXT_LIMIT && !/[\\/\s]/.test(item);

    if (!isValid || items.includes(item)) {
      return;
    }

    change([...items, item]);
    setDraft('');
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
      <div>
        <label className="font-medium" htmlFor={id}>
          {title}
        </label>
        <div className="text-muted-foreground">{description}</div>
      </div>

      <form className="flex gap-2" onSubmit={add}>
        <Input
          className="max-w-64"
          id={id}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={placeholder}
          value={draft}
        />
        <Button type="submit" variant="outline">
          <Plus aria-hidden className="size-4" />
          추가
        </Button>
      </form>

      {items.length > 0 && (
        <ul aria-label={title} className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item}>
              <Badge className="h-6 gap-1.5 pr-1" variant="secondary">
                {item}
                <button
                  aria-label={`${item} 삭제`}
                  className="grid size-4 place-items-center rounded-full outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => change(items.filter((candidate) => candidate !== item))}
                  type="button"
                >
                  <X aria-hidden className="size-3" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RuntimeSettings({ preferences, run }: Props) {
  return (
    <SettingsCard
      action={
        <Button
          onClick={() =>
            run(() => window.tagIn.changePreferences({ execution: { ...DEFAULT_RUNTIME } }))
          }
          variant="outline"
        >
          <RotateCcw aria-hidden className="size-4" />
          기본값으로
        </Button>
      }
      description="파일을 처리하는 시점과 한도를 정합니다. 바뀐 값은 다음 파일부터 적용됩니다."
      title="실행"
    >
      {NUMBER_FIELDS.map((field) => (
        <NumberRow field={field} key={field.key} preferences={preferences} run={run} />
      ))}

      {LIST_FIELDS.map((field) => (
        <ListRow field={field} key={field.key} preferences={preferences} run={run} />
      ))}
    </SettingsCard>
  );
}
