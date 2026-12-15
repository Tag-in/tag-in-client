import { FolderCheck, Play, Workflow, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
}

interface Step {
  title: string;
  detail: string;
  Icon: LucideIcon;
}

const STEPS: Step[] = [
  {
    title: '처리할 폴더를 허용합니다',
    detail: '설정의 "폴더와 프로그램"에서 Tag-in이 다룰 폴더를 허용합니다.',
    Icon: FolderCheck,
  },
  {
    title: '파이프라인을 만듭니다',
    detail: '"새 파이프라인"이나 "예시로 만들기"로 시작해 감시 폴더와 처리 노드를 고릅니다.',
    Icon: Workflow,
  },
  {
    title: '켭니다',
    detail:
      '목록에서 켜면 폴더에 들어오는 파일을 자동으로 처리합니다. 결과는 실행 기록에서 확인하고 되돌릴 수 있습니다.',
    Icon: Play,
  },
];

export function IntroDialog({ open, onClose, onOpenSettings }: Props) {
  function handleOpenChange(isOpen: boolean): void {
    if (!isOpen) {
      onClose();
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tag-in 시작하기</DialogTitle>
          <DialogDescription>
            폴더에 들어온 파일을 자동으로 처리하는 세 단계입니다.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex flex-col gap-3">
          {STEPS.map(({ title, detail, Icon }, index) => (
            <li className="flex gap-3" key={title}>
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="font-medium">
                  {index + 1}. {title}
                </p>
                <p className="text-muted-foreground">{detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <DialogFooter>
          {onOpenSettings !== undefined && (
            <Button onClick={onOpenSettings} variant="outline">
              설정 열기
            </Button>
          )}
          <Button onClick={onClose}>시작하기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
