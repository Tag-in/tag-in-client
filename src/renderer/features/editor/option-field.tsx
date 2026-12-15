import { FolderOpen } from 'lucide-react';
import type { Rule } from '../../../shared/condition/index.ts';
import type { ProgramSummary } from '../../../shared/ipc/index.ts';
import { TIMEOUT_MINUTES, type OptionField as Field } from '../../../shared/pipeline/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArgumentsField, ProgramField } from './command-field.tsx';
import { RuleEditor } from './rule-editor.tsx';
import { VariableField } from './variable-field.tsx';
import { VARIABLES } from './variables.ts';

interface Props {
  field: Field;
  programs: readonly ProgramSummary[];
  value: unknown;
  onChange: (value: unknown) => void;
  run: (command: () => Promise<void>) => void;
}

export function OptionField({ field, programs, value, onChange, run }: Props) {
  const { label, input, optional } = field;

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

  if (input === 'rule') {
    return (
      <fieldset className="flex flex-col gap-1">
        <legend>{label}</legend>
        <RuleEditor rule={value as Rule} onChange={onChange} />
      </fieldset>
    );
  }

  if (input === 'program') {
    return <ProgramField label={label} onChange={onChange} programs={programs} value={value} />;
  }

  if (input === 'arguments') {
    return <ArgumentsField label={label} onChange={onChange} value={value} />;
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
      <VariableField label={title} onChange={write} value={text} variables={VARIABLES[input]} />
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
