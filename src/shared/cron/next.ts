import type { CronSchedule } from './parse.ts';

const SEARCH_DAYS = 366 * 8;

function isDayMatch(schedule: CronSchedule, day: Date): boolean {
  const isDate = schedule.days.includes(day.getDate());
  const isWeekday = schedule.weekdays.includes(day.getDay());

  if (schedule.isDayRestricted && schedule.isWeekdayRestricted) {
    return isDate || isWeekday;
  }

  return isDate && isWeekday;
}

export function nextCronTime(schedule: CronSchedule, after: Date): Date {
  for (let offset = 0; offset <= SEARCH_DAYS; offset += 1) {
    const day = new Date(after.getFullYear(), after.getMonth(), after.getDate() + offset);
    const isMonth = schedule.months.includes(day.getMonth() + 1);

    if (!isMonth || !isDayMatch(schedule, day)) {
      continue;
    }

    for (const hour of schedule.hours) {
      for (const minute of schedule.minutes) {
        const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
        const isExisting = candidate.getHours() === hour;

        if (isExisting && candidate.getTime() > after.getTime()) {
          return candidate;
        }
      }
    }
  }

  throw new Error('다음 실행 시각을 계산하지 못했습니다');
}
