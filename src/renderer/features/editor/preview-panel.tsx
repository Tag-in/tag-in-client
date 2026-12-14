import { X } from 'lucide-react';
import type { PreviewResult, PreviewStep } from '../../../shared/ipc/index.ts';
import { NODE_TYPES } from '../../../shared/pipeline/index.ts';
import { ArgumentList } from '@/components/argument-list';
import { PathText } from '@/components/path-text';
import { Button } from '@/components/ui/button';

const STEP_LABELS: Record<string, string> = {
  'condition-true': '조건: 참',
  'condition-false': '조건: 거짓',
  trash: '휴지통으로',
};

function stepLabel({ operation }: PreviewStep): string {
  return STEP_LABELS[operation] ?? NODE_TYPES[operation].label;
}

export function PreviewPanel({ result, onClose }: { result: PreviewResult; onClose: () => void }) {
  const { total, files } = result;

  return (
    <section
      aria-label="미리보기"
      className="max-h-56 shrink-0 overflow-y-auto border-t border-border"
    >
      <div className="flex items-center justify-between px-3 py-1">
        <h2>
          미리보기{' '}
          <span className="text-xs text-muted-foreground">
            파일 {total}개{total > files.length && ` 중 ${files.length}개`}, 실제 파일은 바꾸지
            않았습니다
          </span>
        </h2>
        <Button aria-label="미리보기 닫기" className="w-8 px-0" onClick={onClose} variant="ghost">
          <X aria-hidden className="size-4" />
        </Button>
      </div>

      {total === 0 && (
        <p className="px-3 py-2 text-muted-foreground">
          감시 폴더에 파일이 없습니다. 파일을 넣고 다시 눌러 주세요.
        </p>
      )}

      <ul>
        {files.map(({ source, steps, error }) => (
          <li key={source} className="border-t border-border px-3 py-1">
            <PathText path={source} />
            {steps.map((step, index) => (
              <div key={index} className="pl-4">
                <div className="flex gap-2">
                  <span className="shrink-0 text-xs text-muted-foreground">{stepLabel(step)}</span>
                  <PathText path={step.to} />
                </div>
                {step.arguments !== undefined && (
                  <div className="pl-4">
                    <ArgumentList values={step.arguments} />
                  </div>
                )}
              </div>
            ))}
            {error !== undefined && <p className="pl-4 text-xs text-destructive">{error}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
