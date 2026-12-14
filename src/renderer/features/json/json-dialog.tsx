import { useEffect, useRef, useState } from 'react';
import { CircleX, RotateCcw, Save, WrapText } from 'lucide-react';
import type { JsonTarget } from '../../../shared/ipc/index.ts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/error';
import { changesOf } from './json-changes.ts';
import { syntaxProblem } from './json-syntax.ts';

const DISCARD_QUESTION = '저장하지 않은 변경이 있습니다. 버릴까요?';

interface Props {
  target: JsonTarget;
  title: string;
  description: string;
  onClose: () => void;
  onSaved?: () => void;
}

export function JsonDialog({ target, title, description, onClose, onSaved }: Props) {
  const [base, setBase] = useState<string>();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isSaving, setSaving] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const opener = useRef(document.activeElement);

  const isLoaded = base !== undefined;
  const isChanged = isLoaded && text !== base;
  const syntax = isLoaded ? syntaxProblem(text) : undefined;
  const changes = isLoaded && isChanged ? changesOf(base, text) : [];
  const canKeep = target.kind === 'broken' || isChanged;
  const canSave = isLoaded && canKeep && syntax === undefined && !isSaving;

  function load(): void {
    setProblem(undefined);
    window.tagIn
      .readJson(target)
      .then((stored) => {
        setBase(stored);
        setText(stored);
      })
      .catch((reason: unknown) => setProblem(errorMessage(reason)));
  }

  useEffect(load, []);

  useEffect(() => {
    if (isLoaded) {
      area.current?.focus();
      area.current?.setSelectionRange(0, 0);
    }
  }, [isLoaded]);

  useEffect(() => {
    if (!isChanged) {
      return;
    }

    const block = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener('beforeunload', block);

    return () => window.removeEventListener('beforeunload', block);
  }, [isChanged]);

  function mayDiscard(): boolean {
    return !isChanged || window.confirm(DISCARD_QUESTION);
  }

  function close(): void {
    if (mayDiscard()) {
      onClose();
    }
  }

  function reload(): void {
    if (mayDiscard()) {
      load();
    }
  }

  function format(): void {
    setText(`${JSON.stringify(JSON.parse(text), null, 2)}\n`);
  }

  function showProblemLine(): void {
    area.current?.focus();
    area.current?.setSelectionRange(syntax!.start, syntax!.end);
  }

  async function save(): Promise<void> {
    setProblem(undefined);
    setSaving(true);

    try {
      const isSaved = await window.tagIn.saveJson(target, base!, text);

      if (isSaved) {
        onSaved?.();
        onClose();
      }
    } catch (reason) {
      setProblem(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  function returnFocus(event: Event): void {
    const element = opener.current;

    if (element instanceof HTMLElement && element.isConnected) {
      event.preventDefault();
      element.focus();
    }
  }

  return (
    <Dialog onOpenChange={(open) => !open && close()} open>
      <DialogContent
        className="sm:max-w-3xl"
        onCloseAutoFocus={returnFocus}
        onKeyDown={(event) => {
          const isSaveKey = (event.metaKey || event.ctrlKey) && event.code === 'KeyS';

          if (isSaveKey) {
            event.preventDefault();

            if (canSave) {
              void save();
            }
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <Textarea
          aria-invalid={syntax !== undefined}
          aria-label="JSON 내용"
          autoCapitalize="off"
          autoCorrect="off"
          className="h-[45vh] resize-none font-mono text-xs"
          disabled={!isLoaded}
          onChange={(event) => setText(event.target.value)}
          ref={area}
          spellCheck={false}
          value={text}
          wrap="off"
        />

        <div aria-live="polite" className="flex flex-col gap-1">
          {syntax !== undefined && (
            <button
              className="flex items-center gap-2 text-left text-destructive underline-offset-4 hover:underline"
              onClick={showProblemLine}
              type="button"
            >
              <CircleX aria-hidden className="size-4 shrink-0" />
              {syntax.line}번째 줄의 JSON 문법이 맞지 않습니다. 눌러서 이동
            </button>
          )}
          {changes.length > 0 && (
            <div className="max-h-20 overflow-y-auto text-muted-foreground">
              <p>바뀐 항목 {changes.length}개</p>
              <ul className="font-mono text-xs">
                {changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </div>
          )}
          {problem !== undefined && (
            <p className="max-h-24 overflow-y-auto wrap-break-word text-destructive" role="alert">
              {problem}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button className="sm:mr-auto" onClick={reload} variant="ghost">
            <RotateCcw aria-hidden />
            다시 읽기
          </Button>
          <Button disabled={!isLoaded || syntax !== undefined} onClick={format} variant="outline">
            <WrapText aria-hidden />
            정리
          </Button>
          <Button disabled={!canSave} onClick={() => void save()}>
            <Save aria-hidden />
            저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
