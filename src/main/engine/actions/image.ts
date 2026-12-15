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
import { planTransfer } from './transfer.ts';
import type { ActionResult, ImageConvertOptions } from './types.ts';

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
  const quality = IMAGE_QUALITIES[options.quality ?? 'normal'] as number;
  const oriented = image.rotate();

  if (options.format === 'png') {
    return oriented.png().toBuffer();
  }

  if (options.format === 'webp') {
    return oriented.webp({ quality }).toBuffer();
  }

  return oriented.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
}

export async function executeImageConvert(
  source: string,
  options: ImageConvertOptions,
  allowedDirs: readonly string[],
  onPlace?: OnPlace,
): Promise<ActionResult> {
  const target = await planImage(source, options);

  await prepareDirectory(source, target, options.folder, allowedDirs);

  const converted = await renderImage(source, options);
  const temporary = await writeTemporary(dirname(target), async () => {
    return Readable.from([converted]);
  });

  try {
    await keepTimes(source, temporary);

    const path = await moveFile(temporary, target, allowedDirs, async (placed) => {
      await onPlace?.(placed, temporary);
    });

    return { operation: 'imageConvert', from: source, to: path };
  } catch (error) {
    await discard(temporary);

    throw error;
  }
}
