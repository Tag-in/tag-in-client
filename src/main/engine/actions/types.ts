import type { NameRule } from '../../../shared/pipeline/index.ts';

export interface ActionResult {
  operation:
    | 'rename'
    | 'replaceName'
    | 'fixExtension'
    | 'convertEncoding'
    | 'imageConvert'
    | 'imageResize'
    | 'stripMetadata'
    | 'move'
    | 'copy'
    | 'zip'
    | 'unzip';
  from: string;
  to: string;
  files?: string[];
}

export interface TransferOptions {
  folder: string;
  subfolder?: string;
  collision?: 'skip' | 'error';
  createFolder?: boolean;
  preservePath?: boolean;
}

export interface ArchiveOptions extends TransferOptions {
  password?: string;
  level?: 'store' | 'fast' | 'normal' | 'maximum';
}

export interface ConvertOptions extends TransferOptions {
  encoding: string;
  newline?: 'lf' | 'crlf';
}

export interface ImageConvertOptions extends TransferOptions {
  format: 'jpeg' | 'png' | 'webp';
  quality?: 'high' | 'normal' | 'low';
  qualityValue?: number;
}

export interface ImageResizeOptions extends TransferOptions {
  longSide?: string;
  width?: number;
  height?: number;
  fit?: 'cover';
  percent?: number;
  skipIfSmaller?: boolean;
  rotate?: string;
}

export interface StripMetadataOptions extends TransferOptions {
  erase?: 'location';
}

export interface RecordOptions {
  folder: string;
  name: string;
  columns: string[];
}

export interface ReplaceOptions {
  find?: string;
  replace?: string;
  regex?: boolean;
  letterCase?: 'lower' | 'upper';
  spaces?: 'trim' | 'underscore' | 'hyphen';
  rules?: NameRule[];
}

export interface CommandOptions {
  extracted?: Record<string, string>;
  program: string;
  arguments: string;
  folder?: string;
  name?: string;
  extension?: string;
  timeout?: number;
}

export interface AuthorizedProgram {
  path: string;
  searchFolders: string[];
}

export interface CommandHost {
  authorize(options: CommandOptions): Promise<AuthorizedProgram>;
  signal?: AbortSignal;
}

export interface CommandOutput {
  stdout: string;
  stderr: string;
}

export interface CommandPlan {
  target?: string;
  arguments: string[];
}
