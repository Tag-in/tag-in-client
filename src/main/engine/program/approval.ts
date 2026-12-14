import { createHash } from 'node:crypto';

export interface ApprovedCommand {
  arguments: string;
  folder?: string;
  name?: string;
  extension?: string;
}

export class ApprovalError extends Error {}

export function approvalHash(sha256: string, command: ApprovedCommand): string {
  const { folder = null, name = null, extension = null } = command;
  const content = JSON.stringify([sha256, command.arguments, folder, name, extension]);

  return createHash('sha256').update(content).digest('hex');
}
