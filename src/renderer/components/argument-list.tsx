export function ArgumentList({ values }: { values: readonly string[] }) {
  return (
    <ol aria-label="인자 목록" className="font-mono text-xs break-all">
      {values.map((value, index) => (
        <li key={index} className="flex gap-2">
          <span aria-hidden className="w-4 shrink-0 text-right text-muted-foreground">
            {index + 1}
          </span>
          <span className="whitespace-pre-wrap">{value === '' ? '""' : value}</span>
        </li>
      ))}
    </ol>
  );
}
