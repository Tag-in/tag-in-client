export const KEPT_BYTES = 16 * 1024;

const CONTINUATION_MASK = 0xc0;
const CONTINUATION_BITS = 0x80;

function isUtf8(bytes: Buffer): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });

    return true;
  } catch {
    return false;
  }
}

function skipBrokenStart(bytes: Buffer): Buffer {
  let start = 0;

  while (start < bytes.length && (bytes[start] & CONTINUATION_MASK) === CONTINUATION_BITS) {
    start += 1;
  }

  return bytes.subarray(start);
}

export function createCapture(platform: NodeJS.Platform = process.platform) {
  let head = Buffer.alloc(0);
  let tail = Buffer.alloc(0);
  let total = 0;

  function decode(bytes: Buffer, encoding: string): string {
    return new TextDecoder(encoding).decode(bytes);
  }

  return {
    add(chunk: Buffer): void {
      total += chunk.length;

      const room = KEPT_BYTES - head.length;
      const rest = chunk.subarray(room);

      head = Buffer.concat([head, chunk.subarray(0, room)]);

      if (rest.length > 0) {
        tail = Buffer.concat([tail, rest]).subarray(-KEPT_BYTES);
      }
    },

    text(): string {
      const omitted = total - head.length - tail.length;
      const isKorean = platform === 'win32' && !isUtf8(head);
      const encoding = isKorean ? 'euc-kr' : 'utf-8';

      if (omitted === 0) {
        return decode(Buffer.concat([head, tail]), encoding);
      }

      const end = isKorean ? tail : skipBrokenStart(tail);

      return `${decode(head, encoding)}\n… ${omitted}바이트 생략 …\n${decode(end, encoding)}`;
    },
  };
}
