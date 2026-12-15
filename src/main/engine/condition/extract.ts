import { lstat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { localDay } from '../../../shared/condition/index.ts';
import {
  EXTRACT_VALUE_LIMIT,
  groupNames,
  METADATA_SOURCES,
} from '../../../shared/extract/index.ts';
import type { PipelineNode } from '../../../shared/pipeline/index.ts';
import { readContent, readPdfInfo, readPhoto } from '../content/index.ts';
import { conditionOperation } from './operation.ts';
import type { Branch } from './types.ts';

const CONTENT_SCAN_LIMIT = 64 * 1024;

const UNSAFE_CHARACTERS = /[<>:"/\\|?*\p{Cc}]/gu;

const PLACEHOLDER_START = /\$\{/g;

export function cleanValue(raw: string): string {
  const safe = raw.replace(UNSAFE_CHARACTERS, '_').replace(PLACEHOLDER_START, '$_{');
  const trimmed = safe.trim().slice(0, EXTRACT_VALUE_LIMIT).trim();

  return trimmed.replace(/^\.+$/, '');
}

async function sourceText(source: unknown, current: string, original: string): Promise<string> {
  if (source === 'name') {
    return basename(current, extname(current));
  }

  const text = await readContent(original, extname(original).slice(1));

  return text.slice(0, CONTENT_SCAN_LIMIT);
}

function dayOf(date: Date | undefined): string | undefined {
  return date === undefined || Number.isNaN(date.getTime()) ? undefined : localDay(date);
}

function numberText(value: number | undefined): string | undefined {
  return value === undefined || value <= 0 ? undefined : String(value);
}

async function photoValue(field: string, path: string): Promise<string | undefined> {
  const photo = await readPhoto(path, extname(path).slice(1));

  if (field === '촬영일') {
    return dayOf(photo.takenAt);
  }

  if (field === '카메라') {
    return photo.camera;
  }

  return numberText(field === '사진너비' ? photo.width : photo.height);
}

async function pdfValue(field: string, path: string): Promise<string | undefined> {
  const info = await readPdfInfo(path);

  if (info === undefined) {
    return undefined;
  }

  if (field === 'PDF제목') {
    return info.title;
  }

  if (field === 'PDF저자') {
    return info.author;
  }

  if (field === '쪽수') {
    return numberText(info.pages);
  }

  return dayOf(info.created);
}

async function fileValue(field: string, path: string): Promise<string | undefined> {
  const { size, mtime, birthtime } = await lstat(path);

  if (field === '파일크기') {
    return String(size);
  }

  return dayOf(field === '수정일' ? mtime : birthtime);
}

async function metadataValue(
  source: string,
  field: string,
  path: string,
): Promise<string | undefined> {
  try {
    if (source === 'photo') {
      return await photoValue(field, path);
    }

    if (source === 'pdf') {
      return await pdfValue(field, path);
    }

    return await fileValue(field, path);
  } catch {
    return undefined;
  }
}

function missing(): Branch {
  return { port: 'missing', operation: conditionOperation('missing') };
}

export async function chooseExtractBranch(
  node: PipelineNode,
  current: string,
  original = current,
): Promise<Branch> {
  const { source, pattern, field } = node.options;

  if (METADATA_SOURCES.includes(source as string)) {
    const raw = await metadataValue(source as string, field as string, original);
    const value = cleanValue(raw ?? '');

    if (value === '') {
      return missing();
    }

    const values = { [field as string]: value };

    return { port: 'found', operation: conditionOperation('found'), values };
  }

  const text = await sourceText(source, current, original);
  const match = new RegExp(pattern as string, 'u').exec(text);

  if (match === null) {
    return missing();
  }

  const values: Record<string, string> = {};

  for (const name of groupNames(pattern as string)) {
    const value = cleanValue(match.groups?.[name] ?? '');

    if (value === '') {
      return missing();
    }

    values[name] = value;
  }

  return { port: 'found', operation: conditionOperation('found'), values };
}
