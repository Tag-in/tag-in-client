import { z } from 'zod';
import { START_VIEWS, THEME_MODES, type Preferences } from '../../../shared/ipc/index.ts';

const WIDTH = z.int().min(800).max(10_000);

const HEIGHT = z.int().min(560).max(10_000);

export const STORED_PREFERENCES = z.strictObject({
  schemaVersion: z.literal(1),
  theme: z.enum(THEME_MODES).optional(),
  window: z
    .strictObject({
      rememberSize: z.boolean().optional(),
      startView: z.enum(START_VIEWS).optional(),
      size: z.strictObject({ width: WIDTH, height: HEIGHT }).optional(),
    })
    .optional(),
});

export type StoredPreferences = z.infer<typeof STORED_PREFERENCES>;

export type WindowSize = NonNullable<NonNullable<StoredPreferences['window']>['size']>;

export const EMPTY_PREFERENCES: StoredPreferences = { schemaVersion: 1 };

export function resolvePreferences(stored: StoredPreferences): Preferences {
  return {
    theme: stored.theme ?? 'system',
    startView: stored.window?.startView ?? 'dashboard',
    rememberWindowSize: stored.window?.rememberSize ?? false,
  };
}

export function mergePreferences(
  stored: StoredPreferences,
  change: Partial<Preferences>,
): StoredPreferences {
  const current = resolvePreferences(stored);
  const next = { ...current, ...change };

  return {
    schemaVersion: 1,
    theme: next.theme,
    window: {
      ...stored.window,
      startView: next.startView,
      rememberSize: next.rememberWindowSize,
    },
  };
}
