const INVOKE_PREFIX = /^Error invoking remote method '[^']*': (\w*Error: )?/;

export function errorMessage(reason: unknown): string {
  const text = reason instanceof Error ? reason.message : String(reason);

  return text.replace(INVOKE_PREFIX, '');
}
