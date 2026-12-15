export type Variable =
  | 'name'
  | 'ext'
  | 'date'
  | 'year'
  | 'month'
  | 'kind'
  | 'taken'
  | 'takenYear'
  | 'takenMonth'
  | 'width'
  | 'height'
  | 'counter';

export const VARIABLE_TYPES: Record<Variable, 'text' | 'number'> = {
  name: 'text',
  ext: 'text',
  date: 'text',
  year: 'text',
  month: 'text',
  kind: 'text',
  taken: 'text',
  takenYear: 'text',
  takenMonth: 'text',
  width: 'number',
  height: 'number',
  counter: 'number',
};
