import { lstat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { Readable } from 'node:stream';
import sharp, { type Sharp } from 'sharp';
import {
  discard,
  keepTimes,
  moveFile,
  prepareDirectory,
  writeTemporary,
  type OnPlace,
} from '../safe-fs/index.ts';
import { eraseLocation } from './exif-location.ts';
import { planTransfer, TransferSkipped } from './transfer.ts';
import type {
  ActionResult,
  ImageConvertOptions,
  ImageResizeOptions,
  StripMetadataOptions,
  TransferOptions,
} from './types.ts';

export const IMAGE_SIZE_LIMIT = 200 * 1024 ** 2;

export const IMAGE_PIXEL_LIMIT = 100_000_000;

export const IMAGE_QUALITIES: Record<string, number> = { high: 90, normal: 80, low: 60 };

const OUTPUT_EXTENSIONS: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };

export async function planImage(
  source: string,
  options: ImageConvertOptions,
  statPath = source,
): Promise<string> {
  const planned = await planTransfer(source, options, statPath);
  const extension = OUTPUT_EXTENSIONS[options.format] as string;
  const stem = basename(planned, extname(planned));

  return join(dirname(planned), `${stem}.${extension}`);
}

export async function openImage(source: string): Promise<Sharp> {
  const { size } = await lstat(source);

  if (size > IMAGE_SIZE_LIMIT) {
    throw new Error(`이미지가 너무 큽니다: ${source}`);
  }

  const image = sharp(source, { limitInputPixels: IMAGE_PIXEL_LIMIT, failOn: 'error' });

  try {
    await image.metadata();
  } catch {
    throw new Error(`지원하지 않거나 열 수 없는 이미지입니다: ${source}`);
  }

  return image;
}

export async function renderImage(source: string, options: ImageConvertOptions): Promise<Buffer> {
  const image = await openImage(source);
  const quality = options.qualityValue ?? (IMAGE_QUALITIES[options.quality ?? 'normal'] as number);
  const oriented = image.rotate();

  if (options.format === 'png') {
    return oriented.png().toBuffer();
  }

  if (options.format === 'webp') {
    return oriented.webp({ quality }).toBuffer();
  }

  return oriented.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
}

async function placeImage(
  operation: 'imageConvert' | 'imageResize' | 'stripMetadata',
  source: string,
  target: string,
  options: TransferOptions,
  rendered: Buffer,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  await prepareDirectory(source, target, options.folder, allowedDirs);

  const temporary = await writeTemporary(dirname(target), async () => {
    return Readable.from([rendered]);
  });

  try {
    await keepTimes(source, temporary);

    const path = await moveFile(temporary, target, allowedDirs, async (placed) => {
      await onPlace?.(placed, temporary);
    });

    return { operation, from: source, to: path };
  } catch (error) {
    await discard(temporary);

    throw error;
  }
}

export async function executeImageConvert(
  source: string,
  options: ImageConvertOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planImage(source, options);
  const rendered = await renderImage(source, options);

  return placeImage('imageConvert', source, target, options, rendered, allowedDirs, onPlace);
}

export async function openResizable(source: string): Promise<Sharp> {
  const image = await openImage(source);
  const { format } = await image.metadata();

  if (format !== 'jpeg' && format !== 'png' && format !== 'webp') {
    throw new Error(`JPG, PNG, WebP만 크기를 바꿀 수 있습니다: ${source}`);
  }

  return image;
}

export async function renderResized(source: string, options: ImageResizeOptions): Promise<Buffer> {
  const image = await openResizable(source);
  const { format, width, height, orientation } = await image.metadata();
  const oriented = image.rotate();
  const turned = options.rotate === undefined ? oriented : oriented.rotate(Number(options.rotate));
  const swapped = (orientation ?? 1) >= 5 || options.rotate === '90' || options.rotate === '270';
  const bothSwapped =
    (orientation ?? 1) >= 5 && (options.rotate === '90' || options.rotate === '270');
  const turnedSwap = swapped && !bothSwapped;
  const currentWidth = turnedSwap ? (height ?? 0) : (width ?? 0);
  const currentHeight = turnedSwap ? (width ?? 0) : (height ?? 0);
  const box = targetBox(options, currentWidth, currentHeight);

  if (box === undefined) {
    return encodeKeepingFormat(turned, format);
  }

  const smaller = currentWidth <= box.width && currentHeight <= box.height;

  if (options.skipIfSmaller === true && options.rotate === undefined && smaller) {
    throw new TransferSkipped(`이미 목표 크기보다 작아 그대로 두었습니다: ${source}`);
  }

  const fitted = turned.resize({
    width: box.width,
    height: box.height,
    fit: options.fit === 'cover' ? 'cover' : 'inside',
    withoutEnlargement: options.fit !== 'cover',
  });

  return encodeKeepingFormat(fitted, format);
}

function targetBox(
  options: ImageResizeOptions,
  currentWidth: number,
  currentHeight: number,
): { width: number; height: number } | undefined {
  if (options.longSide !== undefined) {
    return { width: Number(options.longSide), height: Number(options.longSide) };
  }

  if (options.percent !== undefined) {
    const ratio = options.percent / 100;

    return {
      width: Math.max(1, Math.round(currentWidth * ratio)),
      height: Math.max(1, Math.round(currentHeight * ratio)),
    };
  }

  if (options.width !== undefined || options.height !== undefined) {
    return {
      width: options.width ?? 16384,
      height: options.height ?? 16384,
    };
  }

  return undefined;
}

function encodeKeepingFormat(image: Sharp, format: string | undefined): Promise<Buffer> {
  if (format === 'png') {
    return image.png().toBuffer();
  }

  if (format === 'webp') {
    return image.webp({ quality: IMAGE_QUALITIES.high }).toBuffer();
  }

  return image.jpeg({ quality: IMAGE_QUALITIES.high }).toBuffer();
}

export async function executeStripMetadata(
  source: string,
  options: StripMetadataOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const image = await openResizable(source);
  const { format } = await image.metadata();
  const target = await planTransfer(source, options);
  const oriented = options.erase === 'location' ? image.rotate().keepExif() : image.rotate();
  const encoded = await encodeKeepingFormat(oriented, format);
  const rendered = options.erase === 'location' ? eraseLocation(encoded) : encoded;

  return placeImage('stripMetadata', source, target, options, rendered, allowedDirs, onPlace);
}

export async function executeImageResize(
  source: string,
  options: ImageResizeOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planTransfer(source, options);
  const rendered = await renderResized(source, options);

  return placeImage('imageResize', source, target, options, rendered, allowedDirs, onPlace);
}
