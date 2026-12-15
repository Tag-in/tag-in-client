import { useState } from 'react';
import { Braces, ChevronDown, Plus, Upload, SearchX, Workflow } from 'lucide-react';
import { Tabs } from 'radix-ui';
import type { Snapshot } from '../../shared/ipc/index.ts';
import { PIPELINE_EXAMPLES } from '../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Empty } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CreatePipeline } from './create-pipeline.tsx';
import { JsonDialog } from './json/json-dialog.tsx';
import { PipelineCard } from './pipeline-card.tsx';
import { lastRunTimes, sortByRecent, type PipelineSort } from './pipeline-sort.ts';
import {
  PIPELINE_STATES,
  pipelineGroup,
  pipelineState,
  sharedWatchers,
  type PipelineGroup,
} from './pipeline-status.ts';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
  onEdit: (id: string) => void;
  onShowHistory: (id: string) => void;
}

const STATE_OPTIONS = [
  { value: '', label: '모든 상태' },
  ...Object.entries(PIPELINE_STATES)
    .filter(([value]) => value !== 'manual' && value !== 'function')
    .map(([value, { label }]) => ({ value, label })),
];

const SORT_KEY = 'pipeline-sort';
const TAB_KEY = 'pipeline-tab';

type PipelineTab = Exclude<PipelineGroup, 'function'>;

const TABS: { value: PipelineTab; label: string; hint: string }[] = [
  {
    value: 'auto',
    label: '자동 실행',
    hint: '켜 두면 폴더를 감시하거나 정한 시각에 저절로 실행합니다.',
  },
  {
    value: 'manual',
    label: '직접 실행',
    hint: '파일이나 폴더를 카드에 끌어다 놓거나 골라서 실행합니다.',
  },
];

function toTab(value: string | null): PipelineTab {
  return value === 'manual' ? 'manual' : 'auto';
}

const SORT_OPTIONS = [
  { value: 'name', label: '이름순' },
  { value: 'recent', label: '최근 실행순' },
];

function toSort(value: string | null): PipelineSort {
  return value === 'recent' ? 'recent' : 'name';
}

export function PipelineList({ snapshot, run, onEdit, onShowHistory }: Props) {
  const { pipelines, brokenFiles } = snapshot;
  const [query, setQuery] = useState('');
  const [fixing, setFixing] = useState<number>();
  const [state, setState] = useState('');
  const [tab, setTab] = useState(() => toTab(localStorage.getItem(TAB_KEY)));
  const [order, setOrder] = useState(() => ({
    sort: toSort(localStorage.getItem(SORT_KEY)),
    times: lastRunTimes(pipelines),
  }));

  const needle = query.trim().toLowerCase();
  const matched = pipelines.filter((pipeline) => {
    const isNamed = pipeline.name.toLowerCase().includes(needle);
    const isInState = state === '' || pipelineState(pipeline) === state;

    return isNamed && isInState;
  });
  const shown = order.sort === 'recent' ? sortByRecent(matched, order.times) : matched;
  const groups: Record<PipelineGroup, typeof shown> = { auto: [], manual: [], function: [] };

  shown.forEach((pipeline) => groups[pipelineGroup(pipeline)].push(pipeline));

  function renderCards(items: typeof shown) {
    return (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-4">
        {items.map((pipeline) => (
          <li key={pipeline.id} className="flex *:w-full">
            <PipelineCard
              onEdit={onEdit}
              onShowHistory={onShowHistory}
              pipeline={pipeline}
              run={run}
              sharedWith={sharedWatchers(pipeline, pipelines)}
            />
          </li>
        ))}
      </ul>
    );
  }

  function changeTab(value: string): void {
    const next = toTab(value);

    localStorage.setItem(TAB_KEY, next);
    setTab(next);
  }

  function changeSort(value: string): void {
    const sort = toSort(value);

    localStorage.setItem(SORT_KEY, sort);
    setOrder({ sort, times: lastRunTimes(pipelines) });
  }

  return (
    <section className="mx-auto flex w-full max-w-screen-2xl flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">파이프라인</h1>
          <p className="text-muted-foreground">
            시작 방법별로 나눠 보고, 파일을 끌어다 놓아 바로 실행할 수 있습니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() =>
              run(async () => {
                await window.tagIn.importPipeline();
              })
            }
            variant="outline"
          >
            <Upload aria-hidden />
            가져오기
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                예시로 만들기
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {PIPELINE_EXAMPLES.map((example) => (
                <DropdownMenuItem
                  key={example.key}
                  className="flex-col items-start gap-0.5"
                  onSelect={() =>
                    run(async () => {
                      await window.tagIn.createExamplePipeline(example.key);
                    })
                  }
                >
                  <span>{example.pipeline.name}</span>
                  <span className="text-xs text-muted-foreground">{example.description}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <CreatePipeline run={run}>
            <Button>
              <Plus aria-hidden />새 파이프라인
            </Button>
          </CreatePipeline>
        </div>
      </div>

      {pipelines.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="파이프라인 이름 검색"
            className="w-56 max-w-full"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="이름 검색"
            type="search"
            value={query}
          />
          <Select
            aria-label="상태"
            onValueChange={setState}
            options={STATE_OPTIONS}
            value={state}
          />
          <Select
            aria-label="정렬"
            onValueChange={changeSort}
            options={SORT_OPTIONS}
            value={order.sort}
          />
        </div>
      )}

      {pipelines.length === 0 && (
        <Empty className="border" data-testid="empty-pipelines">
          <Workflow aria-hidden />
          <p className="font-medium text-foreground">아직 파이프라인이 없습니다.</p>
          <p>새 파이프라인을 눌러 감시할 폴더를 골라 주세요.</p>
        </Empty>
      )}

      {pipelines.length > 0 && shown.length === 0 && (
        <Empty className="border">
          <SearchX aria-hidden />
          <p className="font-medium text-foreground">조건에 맞는 파이프라인이 없습니다.</p>
        </Empty>
      )}

      {pipelines.length > 0 && (
        <Tabs.Root className="flex flex-col gap-4" onValueChange={changeTab} value={tab}>
          <div className="border-b border-border">
            <Tabs.List aria-label="시작 방법" className="-mb-px flex gap-4">
              {TABS.map(({ value, label }) => (
                <Tabs.Trigger
                  className="flex h-9 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-1 font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-active:border-foreground data-active:text-foreground"
                  key={value}
                  value={value}
                >
                  {label}
                  <span className="text-xs text-muted-foreground">{groups[value].length}</span>
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </div>

          {TABS.map(({ value, hint }) => (
            <Tabs.Content className="flex flex-col gap-3 outline-none" key={value} value={value}>
              <p className="text-muted-foreground">{hint}</p>
              {groups[value].length === 0 && shown.length > 0 && (
                <Empty className="border">
                  <p>이 탭에는 파이프라인이 없습니다.</p>
                </Empty>
              )}
              {renderCards(groups[value])}
            </Tabs.Content>
          ))}
        </Tabs.Root>
      )}

      {groups.function.length > 0 && (
        <details className="group flex flex-col gap-3" data-testid="function-pipelines">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ChevronDown
              aria-hidden
              className="size-4 text-muted-foreground transition-transform group-open:rotate-0 -rotate-90 motion-reduce:transition-none"
            />
            함수
            <span className="text-xs font-normal text-muted-foreground">
              {groups.function.length}
            </span>
          </summary>
          <p className="my-3 text-muted-foreground">
            다른 파이프라인의 호출 노드에서만 실행되는 파이프라인입니다.
          </p>
          {renderCards(groups.function)}
        </details>
      )}

      {brokenFiles.length > 0 && (
        <Card role="alert">
          <CardHeader>
            <CardTitle className="text-destructive">읽지 못한 파이프라인 파일</CardTitle>
            <CardDescription>
              파일은 바꾸지 않았습니다. 고치면 원본은 .bak 파일로 남고, 파이프라인은 꺼진 상태로
              돌아옵니다.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2">
              {brokenFiles.map(({ file, reason }, index) => (
                <li key={file} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 font-mono text-xs wrap-anywhere">
                    {reason.includes(file) ? reason : `${file}: ${reason}`}
                  </span>
                  <Button onClick={() => setFixing(index)} size="sm" variant="outline">
                    <Braces aria-hidden />
                    JSON으로 고치기
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {fixing !== undefined && (
        <JsonDialog
          description={brokenFiles[fixing]?.reason ?? ''}
          onClose={() => setFixing(undefined)}
          target={{ kind: 'broken', index: fixing }}
          title="파이프라인 파일 고치기"
        />
      )}
    </section>
  );
}
