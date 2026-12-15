import { Plus, Trash2 } from 'lucide-react';
import { CASE_LIMIT, type SwitchCase } from '../../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { matchRule } from './rule-draft.ts';
import { RuleEditor } from './rule-editor.tsx';

function addCase(cases: readonly SwitchCase[]): SwitchCase[] {
  const numbers = cases.map(({ id }) => Number(id.replace('case-', '')));
  const number = Math.max(0, ...numbers) + 1;
  const added = { id: `case-${number}`, name: `갈래 ${number}`, rule: matchRule('kind') };

  return [...cases, added];
}

interface Props {
  label: string;
  cases: SwitchCase[];
  onChange: (cases: SwitchCase[]) => void;
}

export function CasesEditor({ label, cases, onChange }: Props) {
  function change(id: string, part: Partial<SwitchCase>): void {
    onChange(cases.map((each) => (each.id === id ? { ...each, ...part } : each)));
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend>{label}</legend>
      {cases.map(({ id, name, rule }, index) => (
        <div key={id} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Input
              aria-label={`${index + 1}번째 갈래 이름`}
              onChange={(event) => change(id, { name: event.target.value })}
              value={name}
            />
            {cases.length > 1 && (
              <Button
                aria-label={`${name} 갈래 삭제`}
                onClick={() => onChange(cases.filter((each) => each.id !== id))}
                size="icon-sm"
                variant="ghost"
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            )}
          </div>
          <RuleEditor onChange={(next) => change(id, { rule: next })} rule={rule} />
        </div>
      ))}
      {cases.length < CASE_LIMIT && (
        <Button onClick={() => onChange(addCase(cases))} variant="outline">
          <Plus aria-hidden className="size-4" />
          갈래 추가
        </Button>
      )}
    </fieldset>
  );
}
