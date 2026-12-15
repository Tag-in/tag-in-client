import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  Pipeline,
  VariableDeclaration,
  VariableKind,
} from '../../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { INITIAL_BY_KIND } from './draft.ts';

const KIND_OPTIONS = [
  { value: 'number', label: '숫자' },
  { value: 'text', label: '텍스트' },
  { value: 'bool', label: '참/거짓' },
  { value: 'list', label: '목록' },
  { value: 'map', label: '맵' },
];

function initialText(declaration: VariableDeclaration): string {
  if (declaration.type === 'list' || declaration.type === 'map') {
    return JSON.stringify(declaration.initial);
  }

  return String(declaration.initial);
}

function parseCollection(kind: VariableKind, text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text);
    const isList = kind === 'list' && Array.isArray(parsed);
    const isMap = kind === 'map' && typeof parsed === 'object' && parsed !== null;

    return isList || (isMap && !Array.isArray(parsed)) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

interface CurrentProps {
  name: string;
  value: string;
  onWrite: (json: string) => void;
  onReset: () => void;
}

function CurrentValue({ name, value, onWrite, onReset }: CurrentProps) {
  const [text, setText] = useState(value);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">현재 값</span>
      <Input
        aria-label={`${name} 현재 값`}
        className="min-w-32 flex-1 font-mono"
        onChange={(event) => setText(event.target.value)}
        value={text}
      />
      <Button disabled={text === value} onClick={() => onWrite(text)} size="sm" variant="outline">
        적용
      </Button>
      <Button onClick={onReset} size="sm" variant="ghost">
        초기값으로
      </Button>
    </div>
  );
}

interface RowProps {
  name: string;
  current?: string;
  onWrite: (json: string) => void;
  onReset: () => void;
  declaration: VariableDeclaration;
  isTaken: (name: string) => boolean;
  onRename: (to: string) => void;
  onChange: (declaration: VariableDeclaration) => void;
  onRemove: () => void;
}

function Row(props: RowProps) {
  const { name, declaration, current, isTaken } = props;
  const { onRename, onChange, onRemove, onWrite, onReset } = props;
  const [nameText, setNameText] = useState(name);
  const [initial, setInitial] = useState(initialText(declaration));
  const [problem, setProblem] = useState<string>();
  const { type } = declaration;

  function commitName(): void {
    const next = nameText.trim();

    if (next === name) {
      setProblem(undefined);

      return;
    }

    if (next === '' || isTaken(next)) {
      setNameText(name);
      setProblem(next === '' ? '이름을 입력해 주세요' : '이미 있는 이름입니다');

      return;
    }

    setProblem(undefined);
    onRename(next);
  }

  function commitCollection(): void {
    const parsed = parseCollection(type, initial);

    if (parsed === undefined) {
      setProblem(
        type === 'list' ? '목록은 [1, 2]처럼 써야 합니다' : '맵은 {"a": 1}처럼 써야 합니다',
      );

      return;
    }

    setProblem(undefined);
    onChange({ ...declaration, initial: parsed });
  }

  function chooseKind(next: string): void {
    const kind = next as VariableKind;
    const changed = { ...declaration, type: kind, initial: structuredClone(INITIAL_BY_KIND[kind]) };

    setInitial(initialText(changed));
    setProblem(undefined);
    onChange(changed);
  }

  return (
    <li className="flex flex-col gap-1.5 rounded-lg bg-card p-3 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="변수 이름"
          className="w-36 font-mono"
          onBlur={commitName}
          onChange={(event) => setNameText(event.target.value)}
          value={nameText}
        />
        <Select
          aria-label={`${name} 타입`}
          onValueChange={chooseKind}
          options={KIND_OPTIONS}
          value={type}
        />
        {type === 'bool' && (
          <Switch
            aria-label={`${name} 초기값`}
            checked={declaration.initial === true}
            onCheckedChange={(checked) => onChange({ ...declaration, initial: checked })}
          />
        )}
        {type === 'number' && (
          <Input
            aria-label={`${name} 초기값`}
            className="w-28"
            onChange={(event) => {
              setInitial(event.target.value);
              onChange({ ...declaration, initial: Number(event.target.value) });
            }}
            type="number"
            value={initial}
          />
        )}
        {type === 'text' && (
          <Input
            aria-label={`${name} 초기값`}
            className="min-w-32 flex-1"
            onChange={(event) => {
              setInitial(event.target.value);
              onChange({ ...declaration, initial: event.target.value });
            }}
            value={initial}
          />
        )}
        {(type === 'list' || type === 'map') && (
          <Input
            aria-label={`${name} 초기값`}
            className="min-w-32 flex-1 font-mono"
            onBlur={commitCollection}
            onChange={(event) => setInitial(event.target.value)}
            value={initial}
          />
        )}
        <label className="flex items-center gap-2">
          <span>지속</span>
          <Switch
            aria-label={`${name} 지속`}
            checked={declaration.persistent === true}
            onCheckedChange={(checked) =>
              onChange({ ...declaration, persistent: checked ? true : undefined })
            }
          />
        </label>
        <Button aria-label={`${name} 삭제`} onClick={onRemove} size="icon-sm" variant="ghost">
          <Trash2 aria-hidden />
        </Button>
      </div>
      {current !== undefined && (
        <CurrentValue
          key={current}
          name={name}
          onReset={onReset}
          onWrite={onWrite}
          value={current}
        />
      )}
      {problem !== undefined && <p className="text-xs text-warning">{problem}</p>}
    </li>
  );
}

interface Props {
  isOpen: boolean;
  pipeline: Pipeline;
  saved?: Pipeline;
  run: (command: () => Promise<void>) => void;
  onClose: () => void;
  onDeclare: () => void;
  onChange: (name: string, declaration: VariableDeclaration) => void;
  onRename: (from: string, to: string) => void;
  onRemove: (name: string) => void;
}

export function VariablesDialog(props: Props) {
  const { isOpen, pipeline, saved, run, onClose, onDeclare, onChange, onRename, onRemove } = props;
  const [current, setCurrent] = useState<Record<string, string>>({});
  const entries = Object.entries(pipeline.variables ?? {});
  const hasSavedPersistent = Object.values(saved?.variables ?? {}).some((item) => item.persistent);

  function refresh(): void {
    if (saved === undefined || !hasSavedPersistent) {
      setCurrent({});

      return;
    }

    run(async () => setCurrent(await window.tagIn.readVariables(saved.id)));
  }

  useEffect(() => {
    if (isOpen) {
      refresh();
    }
  }, [isOpen]);

  function isSavedPersistent(name: string, declaration: VariableDeclaration): boolean {
    const before = saved?.variables?.[name];

    return (
      before?.persistent === true &&
      declaration.persistent === true &&
      before.type === declaration.type
    );
  }

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open={isOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>변수</DialogTitle>
          <DialogDescription>
            변수를 선언하면 식에서 쓰고 변수 설정 노드로 바꿀 수 있습니다. 지속 변수는 실행이 끝나도
            값이 남습니다.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto p-0.5">
          {entries.map(([name, declaration]) => (
            <Row
              key={name}
              current={isSavedPersistent(name, declaration) ? current[name] : undefined}
              declaration={declaration}
              isTaken={(candidate) => Object.hasOwn(pipeline.variables ?? {}, candidate)}
              name={name}
              onChange={(next) => onChange(name, next)}
              onRemove={() => onRemove(name)}
              onRename={(to) => onRename(name, to)}
              onReset={() =>
                run(async () => {
                  await window.tagIn.resetVariable(saved!.id, name);
                  refresh();
                })
              }
              onWrite={(json) =>
                run(async () => {
                  await window.tagIn.writeVariable(saved!.id, name, json);
                  refresh();
                })
              }
            />
          ))}
          {entries.length === 0 && (
            <li className="text-muted-foreground">선언한 변수가 없습니다</li>
          )}
        </ul>

        <Button className="justify-self-start" onClick={onDeclare} variant="outline">
          <Plus aria-hidden className="size-4" />
          변수 추가
        </Button>
      </DialogContent>
    </Dialog>
  );
}
