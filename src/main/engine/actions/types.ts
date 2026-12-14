export interface ActionResult {
  operation: 'rename' | 'move' | 'copy' | 'zip' | 'unzip';
  from: string;
  to: string;
}

export interface TransferOptions {
  folder: string;
  subfolder?: string;
}
