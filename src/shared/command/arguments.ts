import { PLACEHOLDER } from '../template/index.ts';
import type { CommandValues, CommandVariable } from './types.ts';

export const COMMAND_VARIABLES: readonly CommandVariable[] = [
  'input',
  'output',
  'outputDir',
  'name',
  'ext',
  'date',
  'year',
  'month',
  'kind',
  'taken',
  'takenYear',
  'takenMonth',
  'width',
  'height',
];

const TOKEN = /(?:[^\s"']|"[^"]*"|'[^']*'|["'])+/g;

const QUOTED = /"([^"]*)"|'([^']*)'|(["'])/g;

function unquote(token: string): string {
  return token.replace(QUOTED, (_, double?: string, single?: string, unclosed?: string) => {
    if (unclosed !== undefined) {
      throw new Error('따옴표가 닫히지 않았습니다');
    }

    return double ?? single ?? '';
  });
}

function assertKnownVariables(argument: string): void {
  const rest = argument.replace(PLACEHOLDER, '');

  if (rest.includes('${')) {
    throw new Error(`모르는 변수가 있습니다: ${argument}`);
  }
}

export function parseArguments(template: string): string[] {
  const tokens = template.match(TOKEN) ?? [];
  const parsed = tokens.map(unquote);

  parsed.forEach(assertKnownVariables);

  return parsed;
}

export function usesVariable(parsed: readonly string[], variable: CommandVariable): boolean {
  return parsed.some((argument) => argument.includes(`\${${variable}}`));
}

export function substitute(
  parsed: readonly string[],
  values: CommandValues,
  extracted: Readonly<Record<string, string>> = {},
): string[] {
  const known: Readonly<Record<string, string>> = { ...extracted, ...values };

  return parsed.map((argument) => {
    const value = argument.replace(PLACEHOLDER, (_, name: string) => {
      const found = known[name];

      if (found === undefined) {
        throw new Error(`값이 없습니다: \${${name}}`);
      }

      return found;
    });
    const startsWithVariable = argument.startsWith('${');

    if (startsWithVariable && value.startsWith('-')) {
      throw new Error(`파일에서 온 값이 '-'로 시작해 옵션으로 해석될 수 있습니다: ${value}`);
    }

    return value;
  });
}
