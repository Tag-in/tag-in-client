export interface ActionResult {
  operation: 'rename' | 'move' | 'copy';
  from: string;
  to: string;
}

export interface TransferOptions {
  folder: string;
  subfolder?: string;
}
