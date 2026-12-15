import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { PipelineSummary, RunFilter, RunItem } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { STATUSES } from './status.ts';

const RUN_STATUSES: RunItem['status'][] = ['running', 'succeeded', 'failed', 'undone'];

const STATUS_TABS: { value: FilterValues['status']; label: string }[] = [
  { value: '', label: '전체' },
  ...RUN_STATUSES.map((status) => ({ value: status, label: STATUSES[status].label })),
];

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

function StatusTabs({ values, onChange }: Pick<Props, 'values' | 'onChange'>) {
  const index = STATUS_TABS.findIndex((tab) => tab.value === values.status);

  return (
    <div aria-label="상태" className="rounded-lg bg-muted p-0.5 @2xl:ml-auto" role="group">
      <div className="relative grid grid-cols-5">
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-1/5 rounded-md bg-card shadow-sm motion-safe:transition-transform motion-safe:duration-200"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
        {STATUS_TABS.map(({ value, label }) => (
          <button
            aria-pressed={values.status === value}
            className={cn(
              'relative h-7 rounded-md px-2.5 text-sm whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
              values.status === value ? 'font-medium' : 'text-muted-foreground',
            )}
            key={label}
            onClick={() => onChange({ ...values, status: value })}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function FilterDialog({ values, pipelines, onChange }: Props) {
  const count = Number(values.pipelineId !== '') + Number(values.from !== '' || values.to !== '');

  function change(part: Partial<FilterValues>): void {
    onChange({ ...values, ...part });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal aria-hidden />
          필터
          {count > 0 && <span className="rounded-full bg-muted px-1.5 text-xs">{count}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="grid-cols-1">
        <DialogHeader>
          <DialogTitle>필터</DialogTitle>
          <DialogDescription>파이프라인과 기간으로 기록을 좁힙니다.</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span aria-hidden className="font-medium">
            파이프라인
          </span>
          <Select
            aria-label="파이프라인"
            className="w-full"
            onValueChange={(pipelineId) => change({ pipelineId })}
            options={[
              { value: '', label: '모든 파이프라인' },
              ...pipelines.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            value={values.pipelineId}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span aria-hidden className="font-medium">
            기간
          </span>
          <div className="flex items-center gap-2">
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
        </div>

        <DialogFooter showCloseButton>
          {count > 0 && (
            <Button onClick={() => change({ pipelineId: '', from: '', to: '' })} variant="ghost">
              조건 지우기
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      aria-label={`${label} 조건 지우기`}
      className="flex max-w-full items-center gap-1 rounded-full bg-muted py-1 pr-2 pl-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
      onClick={onRemove}
      type="button"
    >
      <span className="truncate">{label}</span>
      <X aria-hidden className="size-3 shrink-0" />
    </button>
  );
}

export function RunFilterBar({ values, pipelines, onChange }: Props) {
  const { pipelineId, from, to } = values;
  const pipeline = pipelines.find(({ id }) => id === pipelineId);
  const pipelineName = pipeline?.name ?? '삭제된 파이프라인';
  const hasPeriod = from !== '' || to !== '';

  return (
    <div aria-label="기록 필터" className="border-b border-border" role="search">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <div className="relative w-64 max-w-full">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
          />
          <Input
            aria-label="파일 이름 검색"
            className="pl-8"
            maxLength={255}
            onChange={(event) => onChange({ ...values, name: event.target.value })}
            placeholder="파일 이름 검색"
            type="search"
            value={values.name}
          />
        </div>
        <StatusTabs values={values} onChange={onChange} />
        <FilterDialog values={values} pipelines={pipelines} onChange={onChange} />
      </div>

      {(pipelineId !== '' || hasPeriod) && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {pipelineId !== '' && (
            <FilterChip
              label={`파이프라인: ${pipelineName}`}
              onRemove={() => onChange({ ...values, pipelineId: '' })}
            />
          )}
          {hasPeriod && (
            <FilterChip
              label={`기간: ${from} – ${to}`}
              onRemove={() => onChange({ ...values, from: '', to: '' })}
            />
          )}
        </div>
      )}
    </div>
  );
}
