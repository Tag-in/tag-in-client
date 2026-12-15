function twoDigits(number: number): string {
  return String(number).padStart(2, '0');
}

export function localDay(date: Date): string {
  const month = twoDigits(date.getMonth() + 1);
  const day = twoDigits(date.getDate());

  return `${date.getFullYear()}-${month}-${day}`;
}

export function isDay(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
