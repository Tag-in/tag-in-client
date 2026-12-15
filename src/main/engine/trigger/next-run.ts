import { nextCronTime, parseCron } from '../../../shared/cron/index.ts';
import type { PipelineNode } from '../../../shared/pipeline/index.ts';

export interface ScheduleOptions {
  repeat: 'daily' | 'weekly' | 'interval' | 'seconds' | 'cron';
  time?: string;
  weekday?: string;
  every?: number;
  seconds?: number;
  cron?: string;
}

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;
const DAYS_IN_WEEK = 7;

export function scheduleOptions({ options }: PipelineNode): ScheduleOptions {
  const { repeat, time, weekday, every, seconds, cron } = options;

  return { repeat, time, weekday, every, seconds, cron } as ScheduleOptions;
}

export function nextRun(schedule: ScheduleOptions, after: Date): Date {
  if (schedule.repeat === 'seconds') {
    return new Date(after.getTime() + (schedule.seconds ?? 1) * SECOND_MS);
  }

  if (schedule.repeat === 'cron') {
    return nextCronTime(parseCron(schedule.cron ?? ''), after);
  }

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
