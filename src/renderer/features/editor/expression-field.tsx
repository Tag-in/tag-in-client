import { useId } from 'react';
import { EXPRESSION_LENGTH_LIMIT, expressionProblem } from '../../../shared/condition/index.ts';
import { Textarea } from '@/components/ui/textarea';

const HELP: [string, string][] = [
  ['name, stem, ext, kind', '전체 이름, 확장자를 뺀 이름, 확장자, 종류'],
  ['folder.startsWith("업무")', '감시 폴더 안의 하위 폴더 경로'],
  ['size > 10MB', '크기. KB, MB, GB'],
  [
    'created, modified, taken',
    '날짜. taken은 사진을 찍은 날이고 없으면 modified. modified >= "2026-01-31"',
  ],
  ['width, height', '사진의 가로·세로 픽셀. 사진이 아니면 0'],
  ['age(modified) < 7', '지난 일수'],
  ['== != > >= < <=', '비교'],
  ['&& || ! ( )', '그리고, 또는, 아님, 묶기'],
  ['ext in ["jpg", "png"]', '목록 중 하나'],
  ['name contains "영수증"', 'startsWith, endsWith도 됩니다'],
  ['name matches /\\d{4}/', '정규식'],
  ['content contains "합계"', '텍스트·PDF 안의 글. 앞쪽 1MB까지 읽습니다'],
];

interface Props {
  source: string;
  onChange: (source: string) => void;
}

export function ExpressionField({ source, onChange }: Props) {
  const problem = expressionProblem(source);
  const problemId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <Textarea
        aria-describedby={problem === undefined ? undefined : problemId}
        aria-invalid={problem !== undefined}
        aria-label="조건식"
        className="bg-background font-mono"
        maxLength={EXPRESSION_LENGTH_LIMIT}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        value={source}
      />
      {problem !== undefined && (
        <p className="text-xs text-destructive" id={problemId}>
          {problem}
        </p>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">쓰는 법</summary>
        <dl className="mt-1 flex flex-col gap-1">
          {HELP.map(([example, description]) => (
            <div key={example}>
              <dt className="font-mono text-foreground">{example}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
