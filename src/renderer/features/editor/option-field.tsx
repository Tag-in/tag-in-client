import { FolderOpen } from 'lucide-react';
import type { Rule } from '../../../shared/condition/index.ts';
import type { OptionField as Field } from '../../../shared/pipeline/index.ts';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RuleEditor } from './rule-editor.tsx';

const VARIABLE_HINT = '${name} ${ext} ${date} ${year} ${month} ${kind}';

interface Props {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  run: (command: () => Promise<void>) => void;
}

export function OptionField({ field, value, onChange, run }: Props) {
  const { label, input, optional } = field;

  if (input === 'folder') {
    return (
      <div className="flex flex-col gap-1">
        <span>{label}</span>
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

  const hint = input === 'template' ? `${VARIABLE_HINT} \${counter}` : VARIABLE_HINT;

  return (
    <label className="flex flex-col gap-1">
      {optional ? `${label} (선택)` : label}
      <Input
        className="font-mono"
        onChange={(event) => {
          const { value: text } = event.target;

          onChange(optional && text === '' ? undefined : text);
        }}
        value={typeof value === 'string' ? value : ''}
      />
      <span className="font-mono text-xs text-muted-foreground">{hint}</span>
    </label>
  );
}
