const OPERATION = /^condition-(true|false|else|duplicate|new|found|missing|case-[0-9]+)(?::|$)/;

export function conditionOperation(port: string, name?: string): string {
  return name === undefined ? `condition-${port}` : `condition-${port}:${name}`;
}

export function conditionPort(operation: string): string | undefined {
  return OPERATION.exec(operation)?.[1];
}
