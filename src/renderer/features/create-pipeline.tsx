import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  run: (command: () => Promise<void>) => void;
}

export function CreatePipeline({ run }: Props) {
  const [name, setName] = useState('');
  const isEmpty = name.trim() === '';

  function submit(event: FormEvent): void {
    event.preventDefault();

    run(async () => {
      await window.tagIn.createPipeline(name);
      setName('');
    });
  }

  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
      <input
        aria-label="새 파이프라인 이름"
        className="h-9 w-64 rounded-md border border-input bg-background px-3 outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        maxLength={100}
        onChange={(event) => setName(event.target.value)}
        placeholder="새 파이프라인 이름"
        value={name}
      />
      <Button disabled={isEmpty} type="submit">
        <Plus aria-hidden className="size-4" />
        감시 폴더 선택 후 만들기
      </Button>
    </form>
  );
}
