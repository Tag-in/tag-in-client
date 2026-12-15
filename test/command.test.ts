import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { parsePipeline } from '../src/main/engine/pipeline/index.ts';
import { previewPipeline } from '../src/main/engine/preview/index.ts';
import { parseArguments, substitute, type CommandValues } from '../src/shared/command/index.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-in-command-'));

after(() => rmSync(base, { recursive: true, force: true }));

const VALUES: CommandValues = {
  input: '/in/a b.mp4',
  output: '/tmp/a b.mp3',
  outputDir: '/out',
  name: 'a b',
  ext: 'mp4',
  date: '2026-12-14',
  year: '2026',
  month: '12',
  kind: '동영상',
  taken: '2026-12-14',
  takenYear: '2026',
  takenMonth: '12',
  width: '1920',
  height: '1080',
};

function commandPipeline(input: string, options: Record<string, unknown>) {
  const position = { x: 0, y: 0 };
  const watch = { id: 'watch', type: 'watch', options: { folder: input }, position };
  const command = { id: 'n1', type: 'command', options, position };
  const edges = [{ from: 'watch', fromPort: 'out', to: 'n1' }];

  return parsePipeline({ schemaVersion: 1, id: 'p', name: 'c', nodes: [watch, command], edges });
}

test('따옴표로만 묶고 백슬래시는 그대로 둔다', () => {
  const parsed = parseArguments(`-i  "a b" --title='x "y"' C:\\tools\\a "" \n $HOME;|`);

  assert.deepEqual(parsed, ['-i', 'a b', '--title=x "y"', 'C:\\tools\\a', '', '$HOME;|']);
});

test('닫히지 않은 따옴표와 모르는 변수는 거부한다', () => {
  assert.throws(() => parseArguments('"a'), /따옴표/);
  assert.throws(() => parseArguments("it's"), /따옴표/);
  assert.throws(() => parseArguments('${counter}'), /모르는 변수/);
  assert.throws(() => parseArguments('${name'), /모르는 변수/);
});

test('공백·특수문자·한글이 든 값은 인자 하나가 된다', () => {
  const name = '한 글 "$; & | ${ext}';
  const parsed = parseArguments('-o ${name} --title=${name}');
  const filled = substitute(parsed, { ...VALUES, name });

  assert.deepEqual(filled, ['-o', name, `--title=${name}`]);
});

test('변수로 시작하는 인자가 -로 시작하면 멈추고 앞이 고정되면 허용한다', () => {
  const values = { ...VALUES, name: '-rf' };

  assert.throws(() => substitute(['${name}'], values), /옵션으로 해석/);
  assert.throws(() => substitute(['${name}.txt'], values), /옵션으로 해석/);
  assert.deepEqual(substitute(['--title=${name}', '-y'], values), ['--title=-rf', '-y']);
});

test('출력 변수를 쓰면 폴더, 이름, 확장자가 있어야 저장한다', () => {
  const program = 'id';

  assert.throws(() => commandPipeline(base, { program, arguments: '${output}' }), /확장자/);
  assert.throws(() => commandPipeline(base, { program, arguments: '${outputDir}' }), /출력 폴더/);
  assert.throws(() => commandPipeline(base, { program, arguments: '"' }), /arguments/);
  assert.doesNotThrow(() => commandPipeline(base, { program, arguments: '-i ${input}' }));
});

test('미리보기는 최종 인자와 결과 경로를 보여주고 -로 시작하는 이름은 실패다', async () => {
  const input = join(base, 'in');
  const output = join(base, 'out');

  mkdirSync(input);
  mkdirSync(output);
  writeFileSync(join(input, '영상 1.mp4'), 'video');
  writeFileSync(join(input, '-x.mp4'), 'video');
  writeFileSync(join(output, '영상 1.mp3'), 'taken');

  const options = {
    program: 'id',
    arguments: '-i ${input} ${name} ${output}',
    folder: output,
    name: '${name}',
    extension: 'mp3',
  };
  const sources = [join(input, '영상 1.mp4'), join(input, '-x.mp4')];
  const [good, bad] = await previewPipeline(commandPipeline(input, options), sources, [base]);
  const [step] = good.steps;

  assert.equal(step.to, join(output, '영상 1 (1).mp3'));
  assert.deepEqual(step.arguments, ['-i', sources[0], '영상 1', join('<임시 폴더>', '영상 1.mp3')]);
  assert.match(bad.error ?? '', /옵션으로 해석/);
});
