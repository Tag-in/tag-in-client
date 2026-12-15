import { crc32 } from 'node:zlib';

const GPS_POINTER_TAG = 0x8825;
const ENTRY_SIZE = 12;
const TYPE_SIZES: Record<number, number> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  6: 1,
  7: 1,
  8: 2,
  9: 4,
  10: 8,
  11: 4,
  12: 8,
};

interface ExifLocation {
  tiffStart: number;
  tiffEnd: number;
  pngCrcStart?: number;
  pngCrcEnd?: number;
}

function fail(): never {
  throw new Error('위치 정보를 지울 수 없는 사진입니다.');
}

function findJpeg(buffer: Buffer): ExifLocation | undefined {
  let offset = 2;

  while (offset + 4 <= buffer.length && buffer[offset] === 0xff) {
    const marker = buffer[offset + 1] as number;

    if (marker === 0xda) {
      return undefined;
    }

    const length = buffer.readUInt16BE(offset + 2);
    const start = offset + 4;
    const end = offset + 2 + length;

    if (
      marker === 0xe1 &&
      end <= buffer.length &&
      buffer.toString('latin1', start, start + 6) === 'Exif\0\0'
    ) {
      return { tiffStart: start + 6, tiffEnd: end };
    }

    offset = end;
  }

  return undefined;
}

function findPng(buffer: Buffer): ExifLocation | undefined {
  let offset = 8;

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;

    if (type === 'eXIf' && end + 4 <= buffer.length) {
      return {
        tiffStart: start,
        tiffEnd: end,
        pngCrcStart: offset + 4,
        pngCrcEnd: end,
      };
    }

    offset = end + 4;
  }

  return undefined;
}

function findWebp(buffer: Buffer): ExifLocation | undefined {
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const type = buffer.toString('latin1', offset, offset + 4);
    const length = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length;

    if (type === 'EXIF' && end <= buffer.length) {
      const prefixed = buffer.toString('latin1', start, start + 6) === 'Exif\0\0';

      return { tiffStart: prefixed ? start + 6 : start, tiffEnd: end };
    }

    offset = end + (length % 2);
  }

  return undefined;
}

function findExif(buffer: Buffer): ExifLocation | undefined {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    return findJpeg(buffer);
  }

  if (buffer.toString('latin1', 1, 4) === 'PNG') {
    return findPng(buffer);
  }

  if (buffer.toString('latin1', 0, 4) === 'RIFF') {
    return findWebp(buffer);
  }

  return undefined;
}

function zeroLocationIfd(buffer: Buffer, location: ExifLocation): void {
  const { tiffStart, tiffEnd } = location;
  const order = buffer.toString('latin1', tiffStart, tiffStart + 2);

  if (order !== 'II' && order !== 'MM') {
    fail();
  }

  const little = order === 'II';
  const read16 = (position: number): number => {
    return little ? buffer.readUInt16LE(position) : buffer.readUInt16BE(position);
  };
  const read32 = (position: number): number => {
    return little ? buffer.readUInt32LE(position) : buffer.readUInt32BE(position);
  };
  const inside = (position: number, length: number): boolean => {
    return position >= tiffStart && position + length <= tiffEnd;
  };

  const firstIfd = tiffStart + read32(tiffStart + 4);

  if (!inside(firstIfd, 2)) {
    fail();
  }

  const firstCount = read16(firstIfd);

  for (let index = 0; index < firstCount; index += 1) {
    const entry = firstIfd + 2 + index * ENTRY_SIZE;

    if (!inside(entry, ENTRY_SIZE)) {
      fail();
    }

    if (read16(entry) !== GPS_POINTER_TAG) {
      continue;
    }

    const gpsIfd = tiffStart + read32(entry + 8);

    if (!inside(gpsIfd, 2)) {
      fail();
    }

    const gpsCount = read16(gpsIfd);
    const gpsLength = 2 + gpsCount * ENTRY_SIZE + 4;

    if (!inside(gpsIfd, gpsLength)) {
      fail();
    }

    for (let gpsIndex = 0; gpsIndex < gpsCount; gpsIndex += 1) {
      const gpsEntry = gpsIfd + 2 + gpsIndex * ENTRY_SIZE;
      const unit = TYPE_SIZES[read16(gpsEntry + 2)] ?? 1;
      const size = unit * read32(gpsEntry + 4);

      if (size > 4) {
        const valueStart = tiffStart + read32(gpsEntry + 8);

        if (!inside(valueStart, size)) {
          fail();
        }

        buffer.fill(0, valueStart, valueStart + size);
      }
    }

    buffer.fill(0, gpsIfd, gpsIfd + gpsLength);
  }
}

export function eraseLocation(buffer: Buffer): Buffer {
  const location = findExif(buffer);

  if (location === undefined) {
    return buffer;
  }

  const copy = Buffer.from(buffer);

  zeroLocationIfd(copy, location);

  if (location.pngCrcStart !== undefined && location.pngCrcEnd !== undefined) {
    const checksum = crc32(copy.subarray(location.pngCrcStart, location.pngCrcEnd));

    copy.writeUInt32BE(checksum >>> 0, location.pngCrcEnd);
  }

  return copy;
}
