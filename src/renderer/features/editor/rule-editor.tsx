import { Plus, Trash2 } from 'lucide-react';
import { comparatorsOf, FIELDS } from '../../../shared/condition/index.ts';
import type { Comparator, Field, MatchRule, Rule } from '../../../shared/condition/index.ts';
import { KINDS } from '../../../shared/template/index.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ExpressionField } from './expression-field.tsx';
import { changeOp, matchRule } from './rule-draft.ts';
import { FIELD_LABELS } from './rule-summary.ts';

const BYTES_PER_MB = 1024 * 1024;

const OP_LABELS: Record<Rule['op'], string> = {
  match: '속성 하나',
  and: '모두 맞음',
  or: '하나라도 맞음',
  not: '맞지 않음',
  expression: '조건식',
};

const COMPARATOR_LABELS: Record<Comparator, string> = {
  wildcard: '와일드카드 (*, ?)',
  regex: '정규식',
  is: '같음',
  atLeast: '이상 (MB)',
  atMost: '이하 (MB)',
  withinDays: '최근 N일',
  before: '이 날짜 전',
  after: '이 날짜 후',
};

interface ValueProps {
  rule: MatchRule;
  onChange: (value: string | number) => void;
}

function ValueInput({ rule, onChange }: ValueProps) {
  const { field, cmp, value } = rule;

  if (field === 'kind') {
    return (
      <Select
        aria-label="값"
        className="w-full"
        onValueChange={onChange}
        options={KINDS.map((kind) => ({ value: kind, label: kind }))}
        value={String(value)}
      />
    );
  }

  if (field === 'size' || cmp === 'withinDays') {
    const unit = field === 'size' ? BYTES_PER_MB : 1;
    const shown = typeof value === 'number' ? value / unit : '';

    return (
      <Input
        aria-label="값"
        min={0}
        onChange={(event) => {
          const { valueAsNumber } = event.target;

          onChange(Number.isNaN(valueAsNumber) ? '' : Math.round(valueAsNumber * unit));
        }}
        type="number"
        value={shown}
      />
    );
  }

  const isDate = cmp === 'before' || cmp === 'after';

  return (
    <Input
      aria-label="값"
      onChange={(event) => onChange(event.target.value)}
      type={isDate ? 'date' : 'text'}
      value={value}
    />
  );
}

function MatchEditor({ rule, onChange }: { rule: MatchRule; onChange: (rule: Rule) => void }) {
  return (
    <>
      <Select
        aria-label="속성"
        className="w-full"
        onValueChange={(field) => onChange(matchRule(field as Field))}
        options={FIELDS.map((field) => ({ value: field, label: FIELD_LABELS[field] }))}
        value={rule.field}
      />
      <Select
        aria-label="비교 방법"
        className="w-full"
        onValueChange={(cmp) => onChange(matchRule(rule.field, cmp as Comparator))}
        options={comparatorsOf(rule.field).map((cmp) => ({
          value: cmp,
          label: COMPARATOR_LABELS[cmp],
        }))}
        value={rule.cmp}
      />
      <ValueInput rule={rule} onChange={(value) => onChange({ ...rule, value })} />
    </>
  );
}

interface Props {
  rule: Rule;
  onChange: (rule: Rule) => void;
  onRemove?: () => void;
}

export function RuleEditor({ rule, onChange, onRemove }: Props) {
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-muted p-2">
      <div className="flex items-center gap-2">
        <Select
          aria-label="규칙 종류"
          className="flex-1"
          onValueChange={(op) => onChange(changeOp(rule, op as Rule['op']))}
          options={Object.entries(OP_LABELS).map(([op, label]) => ({ value: op, label }))}
          value={rule.op}
        />
        {onRemove !== undefined && (
          <Button aria-label="규칙 삭제" onClick={onRemove} size="icon-sm" variant="ghost">
            <Trash2 aria-hidden className="size-4" />
          </Button>
        )}
      </div>

      {rule.op === 'match' && <MatchEditor rule={rule} onChange={onChange} />}

      {rule.op === 'expression' && (
        <ExpressionField
          source={rule.source}
          onChange={(source) => onChange({ ...rule, source })}
        />
      )}

      {rule.op === 'not' && (
        <RuleEditor rule={rule.rule} onChange={(inner) => onChange({ ...rule, rule: inner })} />
      )}

      {(rule.op === 'and' || rule.op === 'or') && (
        <>
          {rule.rules.map((child, index) => {
            const others = rule.rules.filter((_, other) => other !== index);
            const canRemove = others.length > 0;

            return (
              <RuleEditor
                key={index}
                rule={child}
                onChange={(next) => {
                  const rules = rule.rules.map((old, other) => (other === index ? next : old));

                  onChange({ ...rule, rules });
                }}
                onRemove={canRemove ? () => onChange({ ...rule, rules: others }) : undefined}
              />
            );
          })}
          <Button
            onClick={() => onChange({ ...rule, rules: [...rule.rules, matchRule('name')] })}
            variant="outline"
          >
            <Plus aria-hidden className="size-4" />
            규칙 추가
          </Button>
        </>
      )}
    </div>
  );
}
