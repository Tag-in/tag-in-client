import type { PipelineSummary, RunFilter, RunItem } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { STATUSES } from './status.ts';

const RUN_STATUSES: RunItem['status'][] = ['running', 'succeeded', 'failed', 'undone'];

export interface FilterValues {
  name: string;
  status: RunItem['status'] | '';
  pipelineId: string;
  from: string;
  to: string;
}

export const EMPTY_FILTER: FilterValues = {
  name: '',
  status: '',
  pipelineId: '',
  from: '',
  to: '',
};

function startOfDay(date: string, daysLater = 0): string | undefined {
  const day = new Date(`${date}T00:00`);

  if (Number.isNaN(day.getTime())) {
    return undefined;
  }

  day.setDate(day.getDate() + daysLater);

  return day.toISOString();
}

export function toRunFilter({ name, status, pipelineId, from, to }: FilterValues): RunFilter {
  const filter: RunFilter = {
    name: name.trim() || undefined,
    status: status || undefined,
    pipelineId: pipelineId || undefined,
    since: startOfDay(from),
    until: startOfDay(to, 1),
  };
  const entries = Object.entries(filter).filter(([, value]) => value !== undefined);

  return Object.fromEntries(entries);
}

interface Props {
  values: FilterValues;
  pipelines: PipelineSummary[];
  onChange: (values: FilterValues) => void;
}

export function RunFilterBar({ values, pipelines, onChange }: Props) {
  const isEmpty = Object.values(values).every((value) => value === '');

  function change(part: Partial<FilterValues>): void {
    onChange({ ...values, ...part });
  }

  return (
    <div
      aria-label="기록 필터"
      className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2"
      role="search"
    >
      <Input
        aria-label="파일 이름 검색"
        className="w-56 max-w-full"
        maxLength={255}
        onChange={(event) => change({ name: event.target.value })}
        placeholder="파일 이름 검색"
        type="search"
        value={values.name}
      />

      <Select
        aria-label="상태"
        onChange={(event) => change({ status: event.target.value as FilterValues['status'] })}
        value={values.status}
      >
        <option value="">모든 상태</option>
        {RUN_STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUSES[status].label}
          </option>
        ))}
      </Select>

      <Select
        aria-label="파이프라인"
        className="max-w-48"
        onChange={(event) => change({ pipelineId: event.target.value })}
        value={values.pipelineId}
      >
        <option value="">모든 파이프라인</option>
        {pipelines.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>

      <div className="flex items-center gap-1">
        <Input
          aria-label="시작일"
          max={values.to || '9999-12-31'}
          onChange={(event) => change({ from: event.target.value })}
          type="date"
          value={values.from}
        />
        <span aria-hidden className="text-muted-foreground">
          –
        </span>
        <Input
          aria-label="종료일"
          max="9999-12-31"
          min={values.from}
          onChange={(event) => change({ to: event.target.value })}
          type="date"
          value={values.to}
        />
      </div>

      {!isEmpty && (
        <Button onClick={() => onChange(EMPTY_FILTER)} variant="ghost">
          필터 지우기
        </Button>
      )}
    </div>
  );
}
