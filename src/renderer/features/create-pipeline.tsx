import { useState, type FormEvent, type ReactNode } from 'react';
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

interface Props {
  run: (command: () => Promise<void>) => void;
  children: ReactNode;
}

export function CreatePipeline({ run, children }: Props) {
  const [isOpen, setOpen] = useState(false);
  const [name, setName] = useState('');
  const isEmpty = name.trim() === '';

  function submit(event: FormEvent): void {
    event.preventDefault();
    setOpen(false);

    run(async () => {
      const isCreated = await window.tagIn.createPipeline(name);

      if (isCreated) {
        setName('');
      }
    });
  }

  return (
    <Dialog onOpenChange={setOpen} open={isOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>새 파이프라인</DialogTitle>
          <DialogDescription>
            이름을 적고 감시할 폴더를 고릅니다. 편집기에서 액션을 추가해야 파일이 바뀝니다.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Input
            aria-label="새 파이프라인 이름"
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            placeholder="새 파이프라인 이름"
            value={name}
          />
          <DialogFooter>
            <Button disabled={isEmpty} type="submit">
              감시 폴더 선택 후 만들기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
