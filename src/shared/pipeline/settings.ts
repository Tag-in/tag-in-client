import type { Pipeline, PipelineSettings } from './types.ts';

export interface SettingRange {
  min: number;
  max: number;
  fallback: number;
}

export const SETTING_RANGES: Record<keyof PipelineSettings, SettingRange> = {
  maxIterations: { min: 1, max: 100000, fallback: 1000 },
  maxDepth: { min: 1, max: 256, fallback: 32 },
  maxSeconds: { min: 1, max: 3600, fallback: 60 },
};

export function settingsProblem(value: unknown): string | undefined {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);

  if (!isObject) {
    return 'settings는 객체여야 합니다';
  }

  for (const [key, setting] of Object.entries(value)) {
    if (!Object.hasOwn(SETTING_RANGES, key)) {
      return `settings: 모르는 필드 '${key}'`;
    }

    const { min, max } = SETTING_RANGES[key as keyof PipelineSettings];
    const isInRange = Number.isInteger(setting) && setting >= min && setting <= max;

    if (!isInRange) {
      return `settings.${key}는 ${min}부터 ${max} 사이의 정수여야 합니다`;
    }
  }

  return undefined;
}

export function settingsOf(pipeline: Pipeline): Required<PipelineSettings> {
  const given = pipeline.settings ?? {};

  return {
    maxIterations: given.maxIterations ?? SETTING_RANGES.maxIterations.fallback,
    maxDepth: given.maxDepth ?? SETTING_RANGES.maxDepth.fallback,
    maxSeconds: given.maxSeconds ?? SETTING_RANGES.maxSeconds.fallback,
  };
}
