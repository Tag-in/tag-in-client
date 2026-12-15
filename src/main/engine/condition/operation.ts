import type { Port } from './types.ts';

const PORTS: readonly Port[] = ['true', 'false'];

export function conditionOperation(port: Port): string {
  return `condition-${port}`;
}

export function conditionPort(operation: string): Port | undefined {
  return PORTS.find((port) => conditionOperation(port) === operation);
}
