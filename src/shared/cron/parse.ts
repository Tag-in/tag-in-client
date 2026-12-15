export interface CronSchedule {
  minutes: readonly number[];
  hours: readonly number[];
  days: readonly number[];
  months: readonly number[];
  weekdays: readonly number[];
  isDayRestricted: boolean;
  isWeekdayRestricted: boolean;
}

interface FieldRange {
  label: string;
  min: number;
  max: number;
}

const MINUTE: FieldRange = { label: '분', min: 0, max: 59 };
const HOUR: FieldRange = { label: '시', min: 0, max: 23 };
const DAY: FieldRange = { label: '일', min: 1, max: 31 };
const MONTH: FieldRange = { label: '월', min: 1, max: 12 };
const WEEKDAY: FieldRange = { label: '요일', min: 0, max: 7 };

const FIELD_COUNT = 5;
const SUNDAY_AS_SEVEN = 7;

function parseNumber(text: string, range: FieldRange): number {
  if (!/^[0-9]+$/.test(text)) {
    throw new Error(`${range.label} 칸의 값이 숫자가 아닙니다: ${text}`);
  }

  const value = Number(text);

  if (value < range.min || value > range.max) {
    throw new Error(`${range.label} 칸은 ${range.min}부터 ${range.max}까지입니다: ${text}`);
  }

  return value;
}

function parsePart(part: string, range: FieldRange): number[] {
  const [base, stepText, ...extra] = part.split('/');

  if (extra.length > 0 || base === '') {
    throw new Error(`${range.label} 칸의 형식이 맞지 않습니다: ${part}`);
  }

  const step = stepText === undefined ? 1 : parseNumber(stepText, { ...range, min: 1 });
  let first = range.min;
  let last = range.max;

  if (base !== '*') {
    const [startText, endText, ...rest] = base.split('-');

    if (rest.length > 0) {
      throw new Error(`${range.label} 칸의 형식이 맞지 않습니다: ${part}`);
    }

    first = parseNumber(startText, range);

    if (endText !== undefined) {
      last = parseNumber(endText, range);
    } else if (stepText === undefined) {
      last = first;
    }
  }

  if (first > last) {
    throw new Error(`${range.label} 칸의 범위가 거꾸로입니다: ${part}`);
  }

  const values: number[] = [];

  for (let value = first; value <= last; value += step) {
    values.push(value);
  }

  return values;
}

function parseField(text: string, range: FieldRange): number[] {
  const values = text.split(',').flatMap((part) => parsePart(part, range));
  const unique = new Set(values);

  return [...unique].sort((left, right) => left - right);
}

export function parseCron(text: string): CronSchedule {
  const fields = text.trim().split(/\s+/);

  if (fields.length !== FIELD_COUNT) {
    throw new Error('분 시 일 월 요일, 다섯 칸으로 적어 주세요');
  }

  const [minuteText, hourText, dayText, monthText, weekdayText] = fields;
  const rawWeekdays = parseField(weekdayText, WEEKDAY);
  const weekdays = rawWeekdays.map((value) => (value === SUNDAY_AS_SEVEN ? 0 : value));
  const uniqueWeekdays = [...new Set(weekdays)].sort((left, right) => left - right);

  return {
    minutes: parseField(minuteText, MINUTE),
    hours: parseField(hourText, HOUR),
    days: parseField(dayText, DAY),
    months: parseField(monthText, MONTH),
    weekdays: uniqueWeekdays,
    isDayRestricted: !dayText.startsWith('*'),
    isWeekdayRestricted: !weekdayText.startsWith('*'),
  };
}

export function cronProblem(text: string): string | undefined {
  try {
    parseCron(text);

    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
