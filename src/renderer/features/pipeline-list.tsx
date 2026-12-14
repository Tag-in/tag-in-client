import { Workflow } from 'lucide-react';
import type { Snapshot } from '../../shared/ipc/index.ts';
import { PageHeader } from '@/components/page-header';
import { Empty } from '@/components/ui/empty';
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CreatePipeline } from './create-pipeline.tsx';
import { PipelineRow } from './pipeline-row.tsx';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
  onEdit: (id: string) => void;
  onShowHistory: (id: string) => void;
}

export function PipelineList({ snapshot, run, onEdit, onShowHistory }: Props) {
  const { pipelines, brokenFiles } = snapshot;

  return (
    <section className="flex flex-col">
      <PageHeader title="파이프라인">
        <CreatePipeline run={run} />
      </PageHeader>

      {pipelines.length === 0 && (
        <Empty className="border-b border-border" data-testid="empty-pipelines">
          <Workflow aria-hidden />
          <p className="text-foreground">아직 파이프라인이 없습니다.</p>
          <p>이름을 적고 감시할 폴더를 골라 만들어 주세요.</p>
        </Empty>
      )}

      {pipelines.length > 0 && (
        <div className="overflow-x-auto">
          <Table className="min-w-xl table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-1/5">이름</TableHead>
                <TableHead>감시 폴더</TableHead>
                <TableHead className="w-28">상태</TableHead>
                <TableHead className="w-32">최근 실행</TableHead>
                <TableHead className="w-16">켜기</TableHead>
                <TableHead className="w-14">
                  <span className="sr-only">동작</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <tbody>
              {pipelines.map((pipeline) => (
                <PipelineRow
                  key={pipeline.id}
                  pipeline={pipeline}
                  run={run}
                  onEdit={onEdit}
                  onShowHistory={onShowHistory}
                />
              ))}
            </tbody>
          </Table>
        </div>
      )}

      {pipelines.length > 0 && (
        <p className="px-4 py-2 text-xs text-muted-foreground">
          이름을 눌러 편집기에서 액션을 추가해야 파일이 바뀝니다. 파일이나 폴더를 행에 끌어다 놓으면
          바로 실행합니다.
        </p>
      )}

      {brokenFiles.length > 0 && (
        <div role="alert" className="flex flex-col gap-1 border-y border-border px-4 py-3">
          <h2 className="text-destructive">읽지 못한 파이프라인 파일</h2>
          <p className="text-muted-foreground">
            파일은 바꾸지 않았습니다. 내용을 고치고 앱을 다시 켜 주세요.
          </p>
          <ul className="font-mono text-xs">
            {brokenFiles.map(({ file, reason }) => (
              <li key={file}>{reason.includes(file) ? reason : `${file}: ${reason}`}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
