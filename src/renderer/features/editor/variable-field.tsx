import { useRef, type ReactNode } from 'react';
import { Braces } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { insertVariable, type VariableInfo } from './variables.ts';

interface Props {
  label: string;
  value: string;
  variables: readonly VariableInfo[];
  onChange: (text: string) => void;
  placeholder?: string;
  invalid?: boolean;
  children?: ReactNode;
}

export function VariableField(props: Props) {
  const { label, value, variables, onChange, placeholder, invalid, children } = props;
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number>(undefined);

  function insert(name: string): void {
    const { selectionStart, selectionEnd } = input.current!;
    const next = insertVariable(value, name, selectionStart ?? value.length, selectionEnd ?? 0);

    caret.current = next.caret;
    onChange(next.text);
  }

  function restore(event: Event): void {
    const position = caret.current;
    caret.current = undefined;

    if (position === undefined) {
      return;
    }

    event.preventDefault();
    input.current?.focus();
    input.current?.setSelectionRange(position, position);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button aria-label={`${label}에 변수 넣기`} size="xs" variant="ghost">
              <Braces aria-hidden />
              변수 넣기
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72" onCloseAutoFocus={restore}>
            {variables.map(({ name, description, example }) => (
              <DropdownMenuItem key={name} onSelect={() => insert(name)}>
                <span className="font-mono text-xs">{`\${${name}}`}</span>
                <span className="ml-auto text-right text-xs text-muted-foreground">
                  {description}
                  <span className="block truncate">예: {example}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Input
        aria-invalid={invalid}
        aria-label={label}
        className="font-mono"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        ref={input}
        value={value}
      />
      {children}
    </div>
  );
}
