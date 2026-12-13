export interface PreviewStep {
  operation: string;
  to: string;
}

export interface FilePreview {
  source: string;
  steps: PreviewStep[];
  error?: string;
}
