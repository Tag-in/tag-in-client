import { basename, extname } from 'node:path';
import { EXTRACT_VALUE_LIMIT, groupNames } from '../../../shared/extract/index.ts';
import type { PipelineNode } from '../../../shared/pipeline/index.ts';
import { readContent } from '../content/index.ts';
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

function missing(): Branch {
  return { port: 'missing', operation: conditionOperation('missing') };
}

export async function chooseExtractBranch(
  node: PipelineNode,
  current: string,
  original = current,
): Promise<Branch> {
  const { source, pattern } = node.options;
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
