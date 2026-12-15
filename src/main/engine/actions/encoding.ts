import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import {
  discard,
  keepTimes,
  moveFile,
  prepareDirectory,
  readWhole,
  writeTemporary,
  type OnPlace,
} from '../safe-fs/index.ts';
import { planTransfer } from './transfer.ts';
import type { ActionResult, ConvertOptions } from './types.ts';

export const TEXT_SIZE_LIMIT = 50 * 1024 ** 2;

const DECODERS: Record<string, string> = {
  cp949: 'euc-kr',
  'utf-8': 'utf-8',
  'utf-16le': 'utf-16le',
};

const MARKS = [
  { bytes: [0xff, 0xfe], encoding: 'utf-16le' },
  { bytes: [0xfe, 0xff], encoding: 'utf-16be' },
];

const NEWLINES = { lf: '\n', crlf: '\r\n' };

const UNDECODED = /[\x80-\x9f]/;

function decode(bytes: Buffer, encoding: string): string | undefined {
  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    const isBroken = encoding === 'euc-kr' && UNDECODED.test(text);

    return isBroken ? undefined : text;
  } catch {
    return undefined;
  }
}

function detectAndDecode(bytes: Buffer): string | undefined {
  const marked = MARKS.find((mark) => mark.bytes.every((byte, index) => bytes[index] === byte));

  if (marked !== undefined) {
    return decode(bytes, marked.encoding);
  }

  return decode(bytes, 'utf-8') ?? decode(bytes, 'euc-kr');
}

export async function readConverted(source: string, options: ConvertOptions): Promise<string> {
  const { encoding, newline } = options;
  const bytes = await readWhole(source, TEXT_SIZE_LIMIT);
  const text =
    encoding === 'auto' ? detectAndDecode(bytes) : decode(bytes, DECODERS[encoding] as string);

  if (text === undefined || text.includes('\0')) {
    throw new Error(`텍스트 파일이 아니거나 인코딩이 다릅니다: ${source}`);
  }

  if (newline === undefined) {
    return text;
  }

  return text.replace(/\r\n|\r|\n/g, NEWLINES[newline]);
}

export async function executeConvert(
  source: string,
  options: ConvertOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planTransfer(source, options);

  await prepareDirectory(source, target, options.folder, allowedDirs);

  const converted = await readConverted(source, options);
  const temporary = await writeTemporary(dirname(target), async () => {
    return Readable.from([Buffer.from(converted, 'utf8')]);
  });

  try {
    await keepTimes(source, temporary);

    const path = await moveFile(temporary, target, allowedDirs, async (placed) => {
      await onPlace?.(placed, temporary);
    });

    return { operation: 'convertEncoding', from: source, to: path };
  } catch (error) {
    await discard(temporary);

    throw error;
  }
}
