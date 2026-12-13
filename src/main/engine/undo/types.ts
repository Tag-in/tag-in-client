export interface UndoneStep {
  operation: string;
  from: string;
  to?: string;
}

export interface UndoResult {
  undone: UndoneStep[];
  notices: string[];
  error?: string;
}
