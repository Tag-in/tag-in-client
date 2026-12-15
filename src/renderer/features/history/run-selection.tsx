import { Button } from '@/components/ui/button';

interface Props {
  selectedCount: number;
  retryableCount: number;
  isBusy: boolean;
  onRetry: () => void;
  onUndo: () => void;
  onClear: () => void;
}

export function RunSelection(props: Props) {
  const { selectedCount, retryableCount, isBusy } = props;

  return (
    <div
      aria-label="선택한 실행"
      className="flex flex-wrap items-center gap-2 border-b border-border bg-muted px-4 py-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2"
      role="group"
    >
      <strong className="mr-auto font-semibold">{selectedCount}개 선택</strong>
      {retryableCount > 0 && (
        <Button disabled={isBusy} onClick={props.onRetry} variant="outline">
          실패 {retryableCount}개 재시도
        </Button>
      )}
      <Button disabled={isBusy} onClick={props.onUndo}>
        {selectedCount}개 되돌리기
      </Button>
      <Button onClick={props.onClear} variant="ghost">
        선택 해제
      </Button>
    </div>
  );
}
