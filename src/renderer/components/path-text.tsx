export function PathText({ path }: { path: string }) {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  const head = path.slice(0, cut);
  const tail = path.slice(cut);

  return (
    <span className="flex min-w-0 font-mono text-xs" title={path}>
      <span className="truncate">{head}</span>
      <span className="shrink-0">{tail}</span>
    </span>
  );
}
