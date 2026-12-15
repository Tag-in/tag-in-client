export function splitPath(path: string): { folder: string; name: string } {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));

  return { folder: path.slice(0, cut), name: path.slice(cut + 1) };
}
