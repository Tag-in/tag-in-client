import { ChevronDown } from 'lucide-react';
import {
  COMMAND_EXAMPLES,
  parseArguments,
  type CommandExample,
} from '../../../shared/command/index.ts';
import type { ProgramSummary } from '../../../shared/ipc/index.ts';
import { ArgumentList } from '@/components/argument-list';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select } from '@/components/ui/select';
import { errorMessage } from '@/lib/error';
import { VariableField } from './variable-field.tsx';
import { extractedVariables, VARIABLES } from './variables.ts';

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
      <span className="font-medium">{label}</span>
      <Select
        aria-label={label}
        className="w-full"
        onValueChange={(id) => onChange(id === '' ? undefined : id)}
        options={[
          { value: '', label: '고르지 않음' },
          ...(isMissing ? [{ value, label: '등록 해제된 프로그램' }] : []),
          ...programs.map((program) => ({ value: program.id, label: program.name })),
        ]}
        value={typeof value === 'string' ? value : ''}
      />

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
  extractedNames: readonly string[];
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
  onExample: (example: CommandExample) => void;
}

function parse(template: string): { values: string[]; problem?: string } {
  try {
    return { values: parseArguments(template) };
  } catch (error) {
    return { values: [], problem: errorMessage(error) };
  }
}

export function ArgumentsField(props: ArgumentsFieldProps) {
  const { extractedNames, label, value, onChange, onExample } = props;
  const text = typeof value === 'string' ? value : '';
  const { values, problem } = parse(text);

  function chooseExample(example: CommandExample): void {
    const isReplacing = text.trim() !== '' && text !== example.arguments;

    if (isReplacing && !window.confirm('적어 둔 인자를 예시로 바꿀까요?')) {
      return;
    }

    onExample(example);
  }

  return (
    <VariableField
      invalid={problem !== undefined}
      label={label}
      onChange={onChange}
      placeholder="-i ${input} ${output}"
      value={text}
      variables={[...VARIABLES.arguments, ...extractedVariables(extractedNames)]}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="self-start" size="sm" variant="outline">
            예시 불러오기
            <ChevronDown aria-hidden className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {COMMAND_EXAMPLES.map((example) => (
            <DropdownMenuItem key={example.name} onSelect={() => chooseExample(example)}>
              {example.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {problem !== undefined && <p className="text-xs text-destructive">{problem}</p>}
      {values.length > 0 && <ArgumentList values={values} />}
    </VariableField>
  );
}
