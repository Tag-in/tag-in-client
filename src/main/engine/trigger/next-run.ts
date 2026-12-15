import type { PipelineNode } from '../../../shared/pipeline/index.ts';

export interface ScheduleOptions {
  repeat: 'daily' | 'weekly' | 'interval';
  time?: string;
  weekday?: string;
  every?: number;
}

const MINUTE_MS = 60_000;
const DAYS_IN_WEEK = 7;

export function scheduleOptions({ options }: PipelineNode): ScheduleOptions {
  const { repeat, time, weekday, every } = options;

  return { repeat, time, weekday, every } as ScheduleOptions;
}

export function nextRun(schedule: ScheduleOptions, after: Date): Date {
  if (schedule.repeat === 'interval') {
    const minutes = schedule.every ?? 1;

    return new Date(after.getTime() + minutes * MINUTE_MS);
  }

  const [hour, minute] = (schedule.time ?? '00:00').split(':').map(Number);
  const wantedDay = schedule.repeat === 'weekly' ? Number(schedule.weekday) : undefined;

  for (let offset = 0; offset <= DAYS_IN_WEEK; offset += 1) {
    const candidate = new Date(after);

    candidate.setDate(after.getDate() + offset);
    candidate.setHours(hour, minute, 0, 0);

    const isLater = candidate.getTime() > after.getTime();
    const isWantedDay = wantedDay === undefined || candidate.getDay() === wantedDay;

    if (isLater && isWantedDay) {
      return candidate;
    }
  }

  throw new Error('다음 실행 시각을 계산하지 못했습니다');
}
