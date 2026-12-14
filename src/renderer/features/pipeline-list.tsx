import type { Snapshot } from '../../shared/ipc/index.ts';
import { CreatePipeline } from './create-pipeline.tsx';
import { PipelineRow } from './pipeline-row.tsx';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
}

export function PipelineList({ snapshot, run }: Props) {
  const { pipelines, brokenFiles } = snapshot;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">파이프라인</h1>
      <CreatePipeline run={run} />

      {pipelines.length === 0 && (
        <p className="text-muted-foreground" data-testid="empty-pipelines">
          아직 파이프라인이 없습니다. 이름을 적고 감시할 폴더를 골라 만들어 주세요.
        </p>
      )}

      {pipelines.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-lg table-fixed text-left">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="w-1/4 px-3 py-2 font-medium">이름</th>
                <th className="px-3 py-2 font-medium">감시 폴더</th>
                <th className="w-28 px-3 py-2 font-medium">상태</th>
                <th className="w-16 px-3 py-2 font-medium">켜기</th>
                <th className="w-16 px-3 py-2">
                  <span className="sr-only">동작</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pipelines.map((pipeline) => (
                <PipelineRow key={pipeline.id} pipeline={pipeline} run={run} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pipelines.length > 0 && (
        <p className="text-xs text-muted-foreground">
          지금은 켜짐 상태만 저장합니다. 폴더 감시와 실행은 다음 작업에서 연결합니다.
        </p>
      )}

      {brokenFiles.length > 0 && (
        <div role="alert" className="flex flex-col gap-1">
          <h2 className="font-medium text-destructive">읽지 못한 파이프라인 파일</h2>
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
