import { z } from 'zod';
import { CARD_SIZES, completeLayout } from '../../../shared/dashboard/index.ts';
import {
  START_VIEWS,
  THEME_MODES,
  type Preferences,
  type PreferencesChange,
} from '../../../shared/ipc/index.ts';
import { resolveRuntime } from '../../../shared/runtime/index.ts';
import { STORED_RUNTIME } from '../runtime/index.ts';

const WIDTH = z.int().min(800).max(10_000);

const HEIGHT = z.int().min(560).max(10_000);

const CARD = z.strictObject({
  id: z.string().min(1).max(50),
  size: z.enum(CARD_SIZES),
  hidden: z.boolean(),
});

export const DASHBOARD = z.array(CARD).max(50);

export const STORED_PREFERENCES = z.strictObject({
  schemaVersion: z.literal(1),
  theme: z.enum(THEME_MODES).optional(),
  introSeen: z.boolean().optional(),
  dashboard: DASHBOARD.optional(),
  execution: STORED_RUNTIME.optional(),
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
    introSeen: stored.introSeen ?? false,
    dashboard: completeLayout(stored.dashboard ?? []),
    execution: resolveRuntime(stored.execution),
  };
}

export function mergePreferences(
  stored: StoredPreferences,
  change: PreferencesChange,
): StoredPreferences {
  const current = resolvePreferences(stored);
  const next = { ...current, ...change };

  return {
    schemaVersion: 1,
    theme: next.theme,
    introSeen: next.introSeen,
    dashboard: change.dashboard ?? stored.dashboard,
    execution: change.execution ? { ...stored.execution, ...change.execution } : stored.execution,
    window: {
      ...stored.window,
      startView: next.startView,
      rememberSize: next.rememberWindowSize,
    },
  };
}
