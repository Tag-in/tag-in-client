export interface ActionResult {
  operation: 'rename' | 'move' | 'copy' | 'zip' | 'unzip';
  from: string;
  to: string;
}

export interface TransferOptions {
  folder: string;
  subfolder?: string;
}

export interface CommandOptions {
  arguments: string;
  folder?: string;
  name?: string;
  extension?: string;
}

export interface CommandPlan {
  target?: string;
  arguments: string[];
}
