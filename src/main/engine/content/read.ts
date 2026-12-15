import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const CONTENT_LIMIT = 1024 * 1024;

export const PDF_TIMEOUT_MS = 20000;

const WORKER = fileURLToPath(new URL('./pdf-worker.ts', import.meta.url));

const BINARY_PROBE_BYTES = 8192;

const BYTE_ORDER_MARKS = [
  { bytes: [0xff, 0xfe], encoding: 'utf-16le' },
  { bytes: [0xfe, 0xff], encoding: 'utf-16be' },
];

async function readHead(path: string): Promise<{ bytes: Buffer; isTruncated: boolean }> {
  const { size } = await stat(path);
  const chunks: Buffer[] = [];

  if (size === 0) {
    return { bytes: Buffer.alloc(0), isTruncated: false };
  }

  for await (const chunk of createReadStream(path, { start: 0, end: CONTENT_LIMIT - 1 })) {
    chunks.push(chunk as Buffer);
  }

  return { bytes: Buffer.concat(chunks), isTruncated: size > CONTENT_LIMIT };
}

function decodeText(bytes: Buffer, isTruncated: boolean): string {
  const mark = BYTE_ORDER_MARKS.find(({ bytes: prefix }) => {
    return prefix.every((byte, index) => bytes[index] === byte);
  });

  if (mark !== undefined) {
    return new TextDecoder(mark.encoding).decode(bytes);
  }

  if (bytes.subarray(0, BINARY_PROBE_BYTES).includes(0)) {
    return '';
  }

  const decoded = new TextDecoder('utf-8').decode(bytes);
  const utf8 = isTruncated ? decoded.replace(/�{1,3}$/, '') : decoded;

  if (!utf8.includes('�')) {
    return utf8;
  }

  try {
    return new TextDecoder('euc-kr', { fatal: true }).decode(bytes);
  } catch {
    return utf8;
  }
}

function runPdfWorker(path: string, argument: string): Promise<string> {
  const options = {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    timeout: PDF_TIMEOUT_MS,
    maxBuffer: CONTENT_LIMIT * 4,
    windowsHide: true,
  };

  return new Promise((resolve) => {
    execFile(process.execPath, [WORKER, path, argument], options, (error, stdout) => {
      resolve(error === null ? stdout : '');
    });
  });
}

function extractPdf(path: string): Promise<string> {
  return runPdfWorker(path, String(CONTENT_LIMIT));
}

export interface PdfInfo {
  title?: string;
  author?: string;
  created?: Date;
  pages: number;
}

const PDF_DATE = /^D:(\d{4})(\d{2})?(\d{2})?/;

function pdfDate(value: unknown): Date | undefined {
  const found = typeof value === 'string' ? PDF_DATE.exec(value) : null;

  if (found === null) {
    return undefined;
  }

  const [, year, month = '01', day = '01'] = found;

  return new Date(Number(year), Number(month) - 1, Number(day));
}

function pdfText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export async function readPdfInfo(path: string): Promise<PdfInfo | undefined> {
  const output = await runPdfWorker(path, '--info');

  try {
    const raw = JSON.parse(output) as Record<string, unknown>;

    return {
      title: pdfText(raw.title),
      author: pdfText(raw.author),
      created: pdfDate(raw.created),
      pages: typeof raw.pages === 'number' ? raw.pages : 0,
    };
  } catch {
    return undefined;
  }
}

export async function readContent(path: string, extension: string): Promise<string> {
  const { bytes, isTruncated } = await readHead(path).catch(() => ({
    bytes: Buffer.alloc(0),
    isTruncated: false,
  }));

  if (extension.toLowerCase() === 'pdf' && bytes.subarray(0, 5).toString('latin1') === '%PDF-') {
    return extractPdf(path);
  }

  return decodeText(bytes, isTruncated);
}
