import { useRef } from 'react';
import { FolderOpen, X } from 'lucide-react';
import type { CommandExample } from '../../../shared/command/index.ts';
import type { Rule } from '../../../shared/condition/index.ts';
import type { ProgramSummary } from '../../../shared/ipc/index.ts';
import {
  FOLDER_LIST_LIMIT,
  RECORD_COLUMNS,
  isRetryOptions,
  RETRY_DELAY_LIMIT,
  RETRY_LIMIT,
  SCHEDULE_INTERVAL_LIMIT,
  SCHEDULE_SECONDS_LIMIT,
  TIMEOUT_MINUTES,
  type NameRule,
  type SwitchCase,
  WATCH_DEPTH_LIMIT,
  type OptionField as Field,
} from '../../../shared/pipeline/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { CasesEditor } from './cases-editor.tsx';
import { ArgumentsField, ProgramField } from './command-field.tsx';
import { NameRulesEditor } from './name-rules-editor.tsx';
import { matchRule } from './rule-draft.ts';
import { RuleEditor } from './rule-editor.tsx';
import { VariableField } from './variable-field.tsx';
import { extractedVariables, VARIABLES } from './variables.ts';

const DEPTH_OPTIONS = Array.from({ length: WATCH_DEPTH_LIMIT + 1 }, (_, depth) => {
  const label = depth === 0 ? '보지 않음' : `${depth}단계까지`;

  return { value: String(depth), label };
});

interface Props {
  field: Field;
  programs: readonly ProgramSummary[];
  value: unknown;
  onChange: (value: unknown) => void;
  onExample: (example: CommandExample) => void;
  run: (command: () => Promise<void>) => void;
  extractedNames?: readonly string[];
  variableNames?: readonly string[];
}

export function OptionField(props: Props) {
  const { field, programs, value, onChange, onExample, run, extractedNames = [] } = props;
  const { variableNames = [] } = props;
  const { label, input, optional } = field;
  const passwordInput = useRef<HTMLInputElement>(null);

  if (input === 'password') {
    return (
      <div className="flex flex-col gap-1">
        <label>
          {label} (선택)
          <Input
            ref={passwordInput}
            type="password"
            autoComplete="new-password"
            maxLength={1024}
            placeholder={value ? '새 비밀번호' : '비밀번호 입력'}
          />
        </label>
        <Button
          variant="outline"
          onClick={() => {
            const field = passwordInput.current;

            if (field && field.value) {
              run(async () => {
                const encrypted = await window.tagIn.protectZipPassword(field.value);

                if (field.isConnected) {
                  field.value = '';
                  onChange(encrypted);
                }
              });
            }
          }}
        >
          비밀번호 적용
        </Button>
        {value !== undefined && (
          <Button variant="outline" onClick={() => onChange(undefined)}>
            {value === 'unset' ? '재설정 필요 · 비밀번호 사용 해제' : '저장된 비밀번호 해제'}
          </Button>
        )}
      </div>
    );
  }

  if (input === 'folder') {
    return (
      <div className="flex flex-col gap-1">
        <span>{optional ? `${label} (선택)` : label}</span>
        {typeof value === 'string' ? (
          <PathText path={value} />
        ) : (
          <span className="text-xs text-muted-foreground">고르지 않음</span>
        )}
        <Button
          onClick={() =>
            run(async () => {
              const folder = await window.tagIn.chooseNodeFolder();

              if (folder !== undefined) {
                onChange(folder);
              }
            })
          }
          variant="outline"
        >
          <FolderOpen aria-hidden className="size-4" />
          {label} 선택
        </Button>
      </div>
    );
  }

  if (input === 'folders') {
    const chosen = Array.isArray(value) ? (value as string[]) : [];

    return (
      <div className="flex flex-col gap-1">
        <span>{optional ? `${label} (선택)` : label}</span>
        {chosen.length === 0 && <span className="text-xs text-muted-foreground">고르지 않음</span>}
        {chosen.map((folder) => (
          <div key={folder} className="flex items-center justify-between gap-2">
            <PathText path={folder} />
            <Button
              aria-label={`${folder} 빼기`}
              onClick={() => {
                const rest = chosen.filter((other) => other !== folder);

                onChange(rest.length === 0 ? undefined : rest);
              }}
              size="icon"
              variant="ghost"
            >
              <X aria-hidden className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          disabled={chosen.length >= FOLDER_LIST_LIMIT}
          onClick={() =>
            run(async () => {
              const folder = await window.tagIn.chooseNodeFolder();

              if (folder !== undefined && !chosen.includes(folder)) {
                onChange([...chosen, folder]);
              }
            })
          }
          variant="outline"
        >
          <FolderOpen aria-hidden className="size-4" />
          폴더 추가
        </Button>
      </div>
    );
  }

  if (input === 'retry') {
    const settings = isRetryOptions(value) ? value : { attempts: 0, delaySeconds: 0 };
    const { attempts, delaySeconds } = settings;

    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">{label}</legend>
        <p className="text-xs text-muted-foreground">파일 작업과 명령이 실패했을 때 적용됩니다.</p>
        <label className="flex flex-col gap-1">
          재시도 횟수
          <Input
            max={RETRY_LIMIT}
            min={0}
            onChange={(event) => {
              const next = Number(event.target.value);

              if (event.target.validity.valid) {
                onChange(next === 0 ? undefined : { attempts: next, delaySeconds });
              }
            }}
            step={1}
            type="number"
            value={attempts}
          />
        </label>
        {attempts > 0 && (
          <label className="flex flex-col gap-1">
            재시도 전 대기(초)
            <Input
              max={RETRY_DELAY_LIMIT}
              min={0}
              onChange={(event) => {
                if (event.target.validity.valid) {
                  onChange({ attempts, delaySeconds: Number(event.target.value) });
                }
              }}
              step="any"
              type="number"
              value={delaySeconds}
            />
          </label>
        )}
      </fieldset>
    );
  }

  if (input === 'rule' && optional) {
    if (value === undefined) {
      return (
        <div className="flex flex-col gap-1">
          <span>{label} (선택)</span>
          <span className="text-xs text-muted-foreground">
            조건이 없으면 들어온 파일을 모두 버립니다
          </span>
          <Button variant="outline" onClick={() => onChange(matchRule('kind'))}>
            조건 추가
          </Button>
        </div>
      );
    }

    return (
      <fieldset className="flex flex-col gap-1">
        <legend>{label}</legend>
        <RuleEditor rule={value as Rule} onChange={onChange} />
        <Button variant="outline" onClick={() => onChange(undefined)}>
          조건 없애기
        </Button>
      </fieldset>
    );
  }

  if (input === 'rule') {
    return (
      <fieldset className="flex flex-col gap-1">
        <legend>{label}</legend>
        <RuleEditor rule={value as Rule} onChange={onChange} />
      </fieldset>
    );
  }

  if (input === 'cases') {
    return <CasesEditor cases={value as SwitchCase[]} label={label} onChange={onChange} />;
  }

  if (input === 'nameRules') {
    return (
      <NameRulesEditor label={label} onChange={onChange} rules={value as NameRule[] | undefined} />
    );
  }

  if (input === 'columns') {
    const chosen = Array.isArray(value) ? (value as string[]) : [];

    return (
      <fieldset className="flex flex-col gap-2">
        <legend>{label}</legend>
        {Object.entries(RECORD_COLUMNS).map(([column, text]) => (
          <label key={column} className="flex items-center justify-between gap-3">
            <span>{text}</span>
            <Switch
              aria-label={text}
              checked={chosen.includes(column)}
              onCheckedChange={(checked) => {
                const wanted = checked
                  ? [...chosen, column]
                  : chosen.filter((other) => other !== column);

                onChange(Object.keys(RECORD_COLUMNS).filter((key) => wanted.includes(key)));
              }}
            />
          </label>
        ))}
      </fieldset>
    );
  }

  if (input === 'program') {
    return <ProgramField label={label} onChange={onChange} programs={programs} value={value} />;
  }

  if (input === 'arguments') {
    return (
      <ArgumentsField
        extractedNames={extractedNames}
        label={label}
        onChange={onChange}
        onExample={onExample}
        value={value}
      />
    );
  }

  if (input === 'depth') {
    return (
      <div className="flex flex-col gap-1">
        <span>{label}</span>
        <Select
          aria-label={label}
          className="w-full"
          onValueChange={(depth) => onChange(depth === '0' ? undefined : Number(depth))}
          options={DEPTH_OPTIONS}
          value={typeof value === 'number' ? String(value) : '0'}
        />
        <span className="text-xs text-muted-foreground">
          대상 폴더, 숨김 폴더, 앱 묶음 안의 파일은 처리하지 않습니다
        </span>
      </div>
    );
  }

  if (input === 'choice') {
    const choices = Object.entries(field.choices!).map(([choice, text]) => {
      return { value: choice, label: text };
    });
    const options = optional
      ? [{ value: '', label: field.emptyLabel ?? '바꾸지 않음' }, ...choices]
      : choices;

    return (
      <div className="flex flex-col gap-1">
        <span>{label}</span>
        <Select
          aria-label={label}
          className="w-full"
          onValueChange={(choice) => onChange(choice === '' ? undefined : choice)}
          options={options}
          value={typeof value === 'string' ? value : ''}
        />
      </div>
    );
  }

  if (input === 'variable') {
    const options = variableNames.map((name) => ({ value: name, label: name }));

    if (optional) {
      options.unshift({ value: '', label: '저장하지 않음' });
    }

    return (
      <div className="flex flex-col gap-1">
        <span>{label}</span>
        <Select
          aria-label={label}
          className="w-full"
          onValueChange={(name) => onChange(name === '' ? undefined : name)}
          options={options}
          value={typeof value === 'string' ? value : ''}
        />
        {variableNames.length === 0 && (
          <span className="text-xs text-muted-foreground">
            먼저 캔버스 도구의 변수에서 변수를 선언해 주세요
          </span>
        )}
      </div>
    );
  }

  if (input === 'toggle') {
    return (
      <label className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <Switch
          aria-label={label}
          checked={value === true}
          onCheckedChange={(checked) => onChange(checked ? true : undefined)}
        />
      </label>
    );
  }

  if (input === 'time') {
    return (
      <label className="flex flex-col gap-1">
        {label}
        <Input
          onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
          type="time"
          value={typeof value === 'string' ? value : ''}
        />
      </label>
    );
  }

  if (input === 'interval') {
    return (
      <label className="flex flex-col gap-1">
        {label}
        <Input
          max={SCHEDULE_INTERVAL_LIMIT}
          min={1}
          onChange={(event) => {
            const { value: text } = event.target;

            onChange(text === '' ? undefined : Number(text));
          }}
          step={1}
          type="number"
          value={typeof value === 'number' ? value : ''}
        />
        <span className="text-xs text-muted-foreground">
          1분부터 {SCHEDULE_INTERVAL_LIMIT}분까지 정할 수 있습니다
        </span>
      </label>
    );
  }

  if (input === 'seconds') {
    return (
      <label className="flex flex-col gap-1">
        {label}
        <Input
          max={SCHEDULE_SECONDS_LIMIT}
          min={1}
          onChange={(event) => {
            const { value: text } = event.target;

            onChange(text === '' ? undefined : Number(text));
          }}
          step={1}
          type="number"
          value={typeof value === 'number' ? value : ''}
        />
        <span className="text-xs text-muted-foreground">
          1초부터 {SCHEDULE_SECONDS_LIMIT}초까지 정할 수 있습니다
        </span>
      </label>
    );
  }

  if (input === 'patterns') {
    const patterns = Array.isArray(value) ? value.join('\n') : '';

    return (
      <label className="flex flex-col gap-1">
        {label}
        <Textarea
          value={patterns}
          placeholder={'*.pdf\n!초안*'}
          onChange={(event) => {
            const lines = event.target.value;

            onChange(lines === '' ? undefined : lines.split('\n'));
          }}
        />
        <span className="text-xs text-muted-foreground">
          한 줄에 하나씩 입력합니다. *는 0글자 이상, ?는 한 글자, !는 제외입니다. 비우면 모두
          감시합니다.
        </span>
      </label>
    );
  }

  if (input === 'integer') {
    const [minimum, maximum] = field.range ?? [1, 1];

    return (
      <label className="flex flex-col gap-1">
        {label}
        <Input
          max={maximum}
          min={minimum}
          onChange={(event) => {
            const { value: text } = event.target;

            onChange(text === '' ? undefined : Number(text));
          }}
          step={1}
          type="number"
          value={typeof value === 'number' ? value : ''}
        />
        <span className="text-xs text-muted-foreground">
          {minimum}부터 {maximum}까지, 비우면 정하지 않습니다
        </span>
      </label>
    );
  }

  if (input === 'minutes') {
    return (
      <label className="flex flex-col gap-1">
        {label}
        <Input
          max={TIMEOUT_MINUTES.limit}
          min={1}
          onChange={(event) => {
            const { value: text } = event.target;

            onChange(text === '' ? undefined : Number(text));
          }}
          placeholder={String(TIMEOUT_MINUTES.fallback)}
          step={1}
          type="number"
          value={typeof value === 'number' ? value : ''}
        />
        <span className="text-xs text-muted-foreground">
          비우면 {TIMEOUT_MINUTES.fallback}분, 최대 {TIMEOUT_MINUTES.limit}분
        </span>
      </label>
    );
  }

  const text = typeof value === 'string' ? value : '';
  const title = optional ? `${label} (선택)` : label;

  function write(next: string): void {
    onChange(optional && next === '' ? undefined : next);
  }

  if (input === 'template' || input === 'subfolder' || input === 'outputName') {
    return (
      <VariableField
        label={title}
        onChange={write}
        value={text}
        variables={[...VARIABLES[input], ...extractedVariables(extractedNames)]}
      />
    );
  }

  if (input === 'expression') {
    return (
      <label className="flex flex-col gap-1.5">
        <span className="font-medium">{title}</span>
        <Input className="font-mono" onChange={(event) => write(event.target.value)} value={text} />
        <span className="text-xs text-muted-foreground">
          식입니다. 예: score + 1, upper(name), [1, 2]
        </span>
      </label>
    );
  }

  if (input === 'text') {
    return (
      <label className="flex flex-col gap-1.5">
        <span className="font-medium">{title}</span>
        <Input className="font-mono" onChange={(event) => write(event.target.value)} value={text} />
      </label>
    );
  }

  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-medium">{title}</span>
      <Input className="font-mono" onChange={(event) => write(event.target.value)} value={text} />
      <span className="text-xs text-muted-foreground">점 없이 입력합니다. 예: mp4</span>
    </label>
  );
}
