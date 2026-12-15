import { COMMAND_VARIABLES } from '../../../shared/command/index.ts';

export interface VariableInfo {
  name: string;
  description: string;
  example: string;
}

const DESCRIPTIONS: Record<string, [string, string]> = {
  name: ['확장자를 뺀 파일 이름', '보고서'],
  ext: ['확장자', 'pdf'],
  date: ['파일 수정일', '2026-03-05'],
  year: ['수정한 해', '2026'],
  month: ['수정한 달', '03'],
  kind: ['파일 종류', '문서'],
  taken: ['사진을 찍은 날(없으면 수정일)', '2026-03-05'],
  takenYear: ['찍은 해(없으면 수정한 해)', '2026'],
  takenMonth: ['찍은 달(없으면 수정한 달)', '03'],
  width: ['사진 너비(없으면 0)', '4000'],
  height: ['사진 높이(없으면 0)', '3000'],
  counter: ['비어 있는 첫 번호', '1'],
  input: ['처리하는 파일 경로', '/받은 파일/보고서.pdf'],
  output: ['만들 파일 경로', '/결과/보고서.mp4'],
  outputDir: ['출력 폴더', '/결과'],
};

const FILE_VARIABLES = [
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

function describe(names: readonly string[]): VariableInfo[] {
  return names.map((name) => {
    const [description, example] = DESCRIPTIONS[name];

    return { name, description, example };
  });
}

export function extractedVariables(names: readonly string[]): VariableInfo[] {
  return names.map((name) => ({ name, description: '값 추출로 뽑은 값', example: '삼성' }));
}

export const VARIABLES = {
  template: describe([...FILE_VARIABLES, 'counter']),
  subfolder: describe(FILE_VARIABLES),
  outputName: describe(FILE_VARIABLES),
  arguments: describe(COMMAND_VARIABLES),
};

export function insertVariable(
  text: string,
  name: string,
  start = text.length,
  end = start,
): { text: string; caret: number } {
  const token = `\${${name}}`;
  const head = text.slice(0, start);
  const tail = text.slice(end);

  return { text: `${head}${token}${tail}`, caret: start + token.length };
}
