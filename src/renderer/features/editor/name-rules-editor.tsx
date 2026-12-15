import { Plus, Trash2 } from 'lucide-react';
import {
  LETTER_CASE_MODES,
  NAME_CUT_LIMIT,
  NAME_RULE_KINDS,
  NAME_RULE_LIMIT,
  SPACE_MODES,
  type NameRule,
} from '../../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

const KIND_OPTIONS = Object.entries(NAME_RULE_KINDS).map(([value, label]) => ({ value, label }));

function optionsOf(modes: Record<string, string>) {
  return Object.entries(modes).map(([value, label]) => ({ value, label }));
}

function emptyRule(kind: string): NameRule {
  if (kind === 'prefix' || kind === 'suffix') {
    return { kind, text: '' };
  }

  if (kind === 'cutStart' || kind === 'cutEnd') {
    return { kind, count: 1 };
  }

  if (kind === 'letterCase') {
    return { kind, mode: 'lower' };
  }

  if (kind === 'spaces') {
    return { kind, mode: 'trim' };
  }

  return { kind: 'replace', find: '' };
}

interface RuleProps {
  rule: NameRule;
  position: number;
  onChange: (rule: NameRule) => void;
}

function RuleInputs({ rule, position, onChange }: RuleProps) {
  if (rule.kind === 'replace') {
    return (
      <div className="flex flex-col gap-2">
        <Input
          aria-label={`${position}번째 규칙 찾을 말`}
          onChange={(event) => onChange({ ...rule, find: event.target.value })}
          placeholder="찾을 말"
          value={rule.find}
        />
        <Input
          aria-label={`${position}번째 규칙 바꿀 말`}
          onChange={(event) => onChange({ ...rule, replace: event.target.value })}
          placeholder="바꿀 말 (비우면 지움)"
          value={rule.replace ?? ''}
        />
        <label className="flex items-center justify-between gap-3">
          <span>정규식으로 읽기</span>
          <Switch
            aria-label={`${position}번째 규칙 정규식`}
            checked={rule.regex === true}
            onCheckedChange={(checked) => onChange({ ...rule, regex: checked ? true : undefined })}
          />
        </label>
      </div>
    );
  }

  if (rule.kind === 'prefix' || rule.kind === 'suffix') {
    return (
      <Input
        aria-label={`${position}번째 규칙 붙일 말`}
        onChange={(event) => onChange({ ...rule, text: event.target.value })}
        placeholder="붙일 말"
        value={rule.text}
      />
    );
  }

  if (rule.kind === 'cutStart' || rule.kind === 'cutEnd') {
    return (
      <Input
        aria-label={`${position}번째 규칙 글자 수`}
        max={NAME_CUT_LIMIT}
        min={1}
        onChange={(event) => onChange({ ...rule, count: Number(event.target.value) })}
        step={1}
        type="number"
        value={rule.count}
      />
    );
  }

  const modes = rule.kind === 'letterCase' ? LETTER_CASE_MODES : SPACE_MODES;

  return (
    <Select
      aria-label={`${position}번째 규칙 방식`}
      className="w-full"
      onValueChange={(mode) => onChange({ ...rule, mode } as NameRule)}
      options={optionsOf(modes)}
      value={rule.mode}
    />
  );
}

interface Props {
  label: string;
  rules: NameRule[] | undefined;
  onChange: (rules: NameRule[] | undefined) => void;
}

export function NameRulesEditor({ label, rules, onChange }: Props) {
  const current = rules ?? [];

  function write(next: NameRule[]): void {
    onChange(next.length === 0 ? undefined : next);
  }

  function change(index: number, rule: NameRule): void {
    write(current.map((each, other) => (other === index ? rule : each)));
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend>{label}</legend>
      <p className="text-xs text-muted-foreground">
        위 옵션을 적용한 뒤 위에서 아래로 차례로 적용합니다.
      </p>
      {current.map((rule, index) => (
        <div key={index} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Select
              aria-label={`${index + 1}번째 규칙 종류`}
              className="w-full"
              onValueChange={(kind) => change(index, emptyRule(kind))}
              options={KIND_OPTIONS}
              value={rule.kind}
            />
            <Button
              aria-label={`${index + 1}번째 규칙 삭제`}
              onClick={() => write(current.filter((_, other) => other !== index))}
              size="icon-sm"
              variant="ghost"
            >
              <Trash2 aria-hidden className="size-4" />
            </Button>
          </div>
          <RuleInputs onChange={(next) => change(index, next)} position={index + 1} rule={rule} />
        </div>
      ))}
      {current.length < NAME_RULE_LIMIT && (
        <Button onClick={() => write([...current, emptyRule('replace')])} variant="outline">
          <Plus aria-hidden className="size-4" />
          규칙 추가
        </Button>
      )}
    </fieldset>
  );
}
