import { Plus, Trash2 } from 'lucide-react';
import { comparatorsOf, FIELDS } from '../../../shared/condition/index.ts';
import type { Comparator, Field, MatchRule, Rule } from '../../../shared/condition/index.ts';
import { KINDS } from '../../../shared/template/index.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { changeOp, matchRule } from './rule-draft.ts';

const BYTES_PER_MB = 1024 * 1024;

const OP_LABELS: Record<Rule['op'], string> = {
  match: '속성 하나',
  and: '모두 맞음',
  or: '하나라도 맞음',
  not: '맞지 않음',
};

const FIELD_LABELS: Record<Field, string> = {
  name: '이름',
  extension: '확장자',
  kind: '종류',
  size: '크기',
  createdAt: '생성일',
  modifiedAt: '수정일',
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
      <Select aria-label="값" onChange={(event) => onChange(event.target.value)} value={value}>
        {KINDS.map((kind) => (
          <option key={kind}>{kind}</option>
        ))}
      </Select>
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
        onChange={(event) => onChange(matchRule(event.target.value as Field))}
        value={rule.field}
      >
        {FIELDS.map((field) => (
          <option key={field} value={field}>
            {FIELD_LABELS[field]}
          </option>
        ))}
      </Select>
      <Select
        aria-label="비교 방법"
        onChange={(event) => onChange(matchRule(rule.field, event.target.value as Comparator))}
        value={rule.cmp}
      >
        {comparatorsOf(rule.field).map((cmp) => (
          <option key={cmp} value={cmp}>
            {COMPARATOR_LABELS[cmp]}
          </option>
        ))}
      </Select>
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
    <div className="flex flex-col gap-2 border-l border-border pl-2">
      <div className="flex items-center gap-2">
        <Select
          aria-label="규칙 종류"
          className="flex-1"
          onChange={(event) => onChange(changeOp(rule, event.target.value as Rule['op']))}
          value={rule.op}
        >
          {Object.entries(OP_LABELS).map(([op, label]) => (
            <option key={op} value={op}>
              {label}
            </option>
          ))}
        </Select>
        {onRemove !== undefined && (
          <Button aria-label="규칙 삭제" className="w-8 px-0" onClick={onRemove} variant="ghost">
            <Trash2 aria-hidden className="size-4" />
          </Button>
        )}
      </div>

      {rule.op === 'match' && <MatchEditor rule={rule} onChange={onChange} />}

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
