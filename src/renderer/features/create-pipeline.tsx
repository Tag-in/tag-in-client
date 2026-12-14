import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  run: (command: () => Promise<void>) => void;
}

export function CreatePipeline({ run }: Props) {
  const [name, setName] = useState('');
  const isEmpty = name.trim() === '';

  function submit(event: FormEvent): void {
    event.preventDefault();

    run(async () => {
      const isCreated = await window.tagIn.createPipeline(name);

      if (isCreated) {
        setName('');
      }
    });
  }

  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
      <Input
        aria-label="새 파이프라인 이름"
        className="w-52"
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
