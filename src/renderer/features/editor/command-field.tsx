import { COMMAND_VARIABLES, parseArguments } from '../../../shared/command/index.ts';
import type { ProgramSummary } from '../../../shared/ipc/index.ts';
import { ArgumentList } from '@/components/argument-list';
import { PathText } from '@/components/path-text';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/error';

const COMMAND_HINT = COMMAND_VARIABLES.map((variable) => `\${${variable}}`).join(' ');

interface ProgramFieldProps {
  label: string;
  programs: readonly ProgramSummary[];
  value: unknown;
  onChange: (value: unknown) => void;
}

export function ProgramField({ label, programs, value, onChange }: ProgramFieldProps) {
  const selected = programs.find((program) => program.id === value);
  const isMissing = typeof value === 'string' && selected === undefined;

  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1">
        {label}
        <Select
          onChange={(event) => {
            const { value: id } = event.target;

            onChange(id === '' ? undefined : id);
          }}
          value={typeof value === 'string' ? value : ''}
        >
          <option value="">고르지 않음</option>
          {isMissing && <option value={value}>등록 해제된 프로그램</option>}
          {programs.map((program) => (
            <option key={program.id} value={program.id}>
              {program.name}
            </option>
          ))}
        </Select>
      </label>

      {selected !== undefined && <PathText path={selected.path} />}
      {selected?.isInterpreter === true && (
        <span className="text-xs text-warning">
          셸·인터프리터입니다. 인자를 코드로 실행할 수 있습니다.
        </span>
      )}
      {programs.length === 0 && (
        <span className="text-xs text-muted-foreground">
          설정 화면에서 프로그램을 먼저 등록해 주세요.
        </span>
      )}
    </div>
  );
}

interface ArgumentsFieldProps {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}

function parse(template: string): { values: string[]; problem?: string } {
  try {
    return { values: parseArguments(template) };
  } catch (error) {
    return { values: [], problem: errorMessage(error) };
  }
}

export function ArgumentsField({ label, value, onChange }: ArgumentsFieldProps) {
  const text = typeof value === 'string' ? value : '';
  const { values, problem } = parse(text);

  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1">
        {label}
        <Input
          aria-invalid={problem !== undefined}
          className="font-mono"
          onChange={(event) => onChange(event.target.value)}
          placeholder="-i ${input} ${output}"
          value={text}
        />
      </label>
      <span className="font-mono text-xs text-muted-foreground">{COMMAND_HINT}</span>
      {problem !== undefined && <p className="text-xs text-destructive">{problem}</p>}
      {values.length > 0 && <ArgumentList values={values} />}
    </div>
  );
}
