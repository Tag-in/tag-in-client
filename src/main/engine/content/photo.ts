import exifr from 'exifr';

export interface PhotoInfo {
  takenAt?: Date;
  camera?: string;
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
  'Make',
  'Model',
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

function cameraOf(make: unknown, model: unknown): string | undefined {
  const brand = typeof make === 'string' ? make.trim() : '';
  const name = typeof model === 'string' ? model.trim() : '';

  if (name.startsWith(brand)) {
    return name === '' ? undefined : name;
  }

  return `${brand} ${name}`.trim();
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

  const takenAt = dateOf(tags.DateTimeOriginal, tags.CreateDate);
  const camera = cameraOf(tags.Make, tags.Model);

  return { takenAt, camera, width, height };
}
