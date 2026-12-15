interface FileType {
  extensions: readonly string[];
  signatures: readonly (readonly [number, string])[];
}

const ZIP_FAMILY = [
  'zip',
  'docx',
  'xlsx',
  'pptx',
  'hwpx',
  'odt',
  'ods',
  'odp',
  'jar',
  'apk',
  'cbz',
  'epub',
];

const TYPES: readonly FileType[] = [
  { extensions: ['jpg', 'jpeg', 'jfif', 'jpe'], signatures: [[0, '\xff\xd8\xff']] },
  { extensions: ['png', 'apng'], signatures: [[0, '\x89PNG\r\n\x1a\n']] },
  { extensions: ['gif'], signatures: [[0, 'GIF87a']] },
  { extensions: ['gif'], signatures: [[0, 'GIF89a']] },
  { extensions: ['pdf', 'ai'], signatures: [[0, '%PDF-']] },
  {
    extensions: ['webp'],
    signatures: [
      [0, 'RIFF'],
      [8, 'WEBP'],
    ],
  },
  {
    extensions: ['wav'],
    signatures: [
      [0, 'RIFF'],
      [8, 'WAVE'],
    ],
  },
  {
    extensions: ['avi'],
    signatures: [
      [0, 'RIFF'],
      [8, 'AVI '],
    ],
  },
  { extensions: ['heic', 'heif'], signatures: [[4, 'ftypheic']] },
  { extensions: ['heic', 'heif'], signatures: [[4, 'ftypheix']] },
  { extensions: ['heif', 'heic', 'avif'], signatures: [[4, 'ftypmif1']] },
  { extensions: ['avif'], signatures: [[4, 'ftypavif']] },
  { extensions: ['mov'], signatures: [[4, 'ftypqt  ']] },
  { extensions: ['m4a', 'm4b', 'mp4'], signatures: [[4, 'ftypM4A ']] },
  { extensions: ['mp4', 'm4v', 'm4a', 'mov'], signatures: [[4, 'ftypisom']] },
  { extensions: ['mp4', 'm4v', 'm4a', 'mov'], signatures: [[4, 'ftypmp4']] },
  { extensions: ['mp4', 'm4v', 'm4a', 'mov'], signatures: [[4, 'ftypavc1']] },
  { extensions: ['mp3', 'aac', 'flac'], signatures: [[0, 'ID3']] },
  { extensions: ['flac'], signatures: [[0, 'fLaC']] },
  { extensions: ['7z'], signatures: [[0, '7z\xbc\xaf\x27\x1c']] },
  { extensions: ['rar', 'cbr'], signatures: [[0, 'Rar!\x1a\x07']] },
  { extensions: ['gz', 'tgz', 'svgz'], signatures: [[0, '\x1f\x8b\x08']] },
  { extensions: ZIP_FAMILY, signatures: [[0, 'PK\x03\x04']] },
];

const DETECTABLE = new Set(TYPES.flatMap(({ extensions }) => extensions));

export const HEAD_LENGTH = 16;

export function correctedExtension(head: Buffer, extension: string): string | undefined {
  const text = head.toString('latin1');
  const found = TYPES.find(({ signatures }) => {
    return signatures.every(([offset, signature]) => text.startsWith(signature, offset));
  });
  const current = extension.toLowerCase();
  const isReplaceable = current === '' || DETECTABLE.has(current);

  if (found === undefined || !isReplaceable || found.extensions.includes(current)) {
    return undefined;
  }

  return found.extensions[0];
}
