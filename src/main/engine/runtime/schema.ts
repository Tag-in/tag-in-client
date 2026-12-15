import { z } from 'zod';
import { LIST_ITEM_LIMIT, LIST_TEXT_LIMIT, NUMBER_RANGES } from '../../../shared/runtime/index.ts';

const EXTENSION = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^\.[^\\/\s]+$/)
  .max(LIST_TEXT_LIMIT);

const NAME = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[^\\/]+$/)
  .max(LIST_TEXT_LIMIT);

function numberOf(key: keyof typeof NUMBER_RANGES) {
  const { min, max } = NUMBER_RANGES[key];

  return z.int().min(min).max(max);
}

export const RUNTIME = z.strictObject({
  stableMs: numberOf('stableMs'),
  extraTemporaryExtensions: z.array(EXTENSION).max(LIST_ITEM_LIMIT),
  extraIgnoredNames: z.array(NAME).max(LIST_ITEM_LIMIT),
  runLimit: numberOf('runLimit'),
  heavyLimit: numberOf('heavyLimit'),
  lockRetries: numberOf('lockRetries'),
  zipEntryLimit: numberOf('zipEntryLimit'),
  zipSizeLimitGb: numberOf('zipSizeLimitGb'),
  previewLimit: numberOf('previewLimit'),
  gateFailBlock: numberOf('gateFailBlock'),
  gateFailWarn: numberOf('gateFailWarn'),
  gateTrashBlock: numberOf('gateTrashBlock'),
  gateTrashWarn: numberOf('gateTrashWarn'),
  gateUnchangedWarn: numberOf('gateUnchangedWarn'),
  gateCollisionWarn: numberOf('gateCollisionWarn'),
  gateSeconds: numberOf('gateSeconds'),
});

export const STORED_RUNTIME = RUNTIME.partial();
