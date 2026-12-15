import exifr from 'exifr';

export interface PhotoInfo {
  takenAt?: Date;
  width: number;
  height: number;
}

const PHOTO_EXTENSIONS = [
  'jpg',
  'jpeg',
  'jfif',
  'tif',
  'tiff',
  'heic',
  'heif',
  'png',
  'webp',
  'avif',
];

const TAGS = [
  'DateTimeOriginal',
  'CreateDate',
  'ExifImageWidth',
  'ExifImageHeight',
  'ImageWidth',
  'ImageHeight',
];

function numberOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function dateOf(...values: unknown[]): Date | undefined {
  return values.find((value): value is Date => {
    return value instanceof Date && !Number.isNaN(value.getTime());
  });
}

export function isPhoto(extension: string): boolean {
  return PHOTO_EXTENSIONS.includes(extension.toLowerCase());
}

export async function readPhoto(path: string, extension: string): Promise<PhotoInfo> {
  const empty = { width: 0, height: 0 };

  if (!isPhoto(extension)) {
    return empty;
  }

  const tags = await exifr.parse(path, { pick: TAGS, ihdr: true }).catch(() => undefined);

  if (typeof tags !== 'object' || tags === null) {
    return empty;
  }

  const width = numberOf(tags.ExifImageWidth) || numberOf(tags.ImageWidth);
  const height = numberOf(tags.ExifImageHeight) || numberOf(tags.ImageHeight);

  return { takenAt: dateOf(tags.DateTimeOriginal, tags.CreateDate), width, height };
}
