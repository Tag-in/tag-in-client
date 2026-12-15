import type { RuntimeNumberKey, RuntimeSettings } from './types.ts';

export interface NumberRange {
  min: number;
  max: number;
  fallback: number;
}

export const NUMBER_RANGES: Record<RuntimeNumberKey, NumberRange> = {
  stableMs: { min: 500, max: 60_000, fallback: 2000 },
  runLimit: { min: 1, max: 10_000, fallback: 1000 },
  heavyLimit: { min: 1, max: 8, fallback: 1 },
  lockRetries: { min: 0, max: 8, fallback: 5 },
  zipEntryLimit: { min: 1, max: 50_000, fallback: 10_000 },
  zipSizeLimitGb: { min: 1, max: 16, fallback: 4 },
  previewLimit: { min: 1, max: 500, fallback: 100 },
};

export const LIST_ITEM_LIMIT = 50;

export const LIST_TEXT_LIMIT = 100;

export const DEFAULT_RUNTIME: RuntimeSettings = {
  stableMs: NUMBER_RANGES.stableMs.fallback,
  extraTemporaryExtensions: [],
  extraIgnoredNames: [],
  runLimit: NUMBER_RANGES.runLimit.fallback,
  heavyLimit: NUMBER_RANGES.heavyLimit.fallback,
  lockRetries: NUMBER_RANGES.lockRetries.fallback,
  zipEntryLimit: NUMBER_RANGES.zipEntryLimit.fallback,
  zipSizeLimitGb: NUMBER_RANGES.zipSizeLimitGb.fallback,
  previewLimit: NUMBER_RANGES.previewLimit.fallback,
};

export function resolveRuntime(stored: Partial<RuntimeSettings> | undefined): RuntimeSettings {
  return { ...DEFAULT_RUNTIME, ...stored };
}
