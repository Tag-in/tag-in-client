import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  runChecks,
  PIPELINE_EXAMPLES,
  NODE_TYPES,
  type Pipeline,
} from '../src/shared/pipeline/index.ts';
import { isTemplate, PLACEHOLDER, usesCounter } from '../src/shared/template/index.ts';
import { render, TemplateError, type TemplateValues } from '../src/main/engine/template/index.ts';

const values: TemplateValues = {
  name: '보고서',
  ext: 'pdf',
  kind: '문서',
  date: '2026-03-04',
  year: '2026',
  month: '03',
  taken: '2026-02-01',
  takenYear: '2026',
  takenMonth: '02',
  width: '1920',
  height: '1080',
  counter: '2',
};

function oldRender(template: string): string {
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    const known = Object.hasOwn(values, name);

    return known ? values[name as keyof TemplateValues] : placeholder;
  });
}

const TEMPLATE_INPUTS = ['template', 'subfolder', 'outputName'];

function exampleTemplates(): string[] {
  return PIPELINE_EXAMPLES.flatMap(({ pipeline }) => {
    return pipeline.nodes.flatMap((node) => {
      const fields = Object.entries(NODE_TYPES[node.type].options);
      const inputs = fields.filter(([, field]) => TEMPLATE_INPUTS.includes(field.input));

      return inputs.flatMap(([key]) => {
        const value = node.options[key];

        return typeof value === 'string' ? [value] : [];
      });
    });
  });
}

test('예시 파이프라인의 템플릿은 예전과 같은 결과를 낸다', () => {
  const templates = exampleTemplates();

  assert.ok(templates.length > 0);

  for (const template of templates) {
    assert.equal(isTemplate(template), true, template);
    assert.equal(render(template, values), oldRender(template), template);
  }
});

test('기존 변수 12개는 같은 글자로 나온다', () => {
  const names = Object.keys(values);
  const template = names.map((name) => `\${${name}}`).join('|');

  assert.equal(render(template, values), oldRender(template));
});

test('식은 변수와 함수를 함께 쓴다', () => {
  assert.equal(render('${upper(name)}_${year}${month}', values), '보고서_202603');
  assert.equal(render('${padStart(text(counter), 3, "0")}', values), '002');
  assert.equal(render('${width > height ? "가로" : "세로"}', values), '가로');
  assert.equal(render('${width * height}', values), '2073600');
});

test('$${는 글자 그대로 남긴다', () => {
  assert.equal(render('$${name}', values), '${name}');
});

test('식 오류는 입력칸과 위치를 알린다', () => {
  assert.throws(
    () => render('a${year + 1}', values, '새 이름'),
    (error: unknown) => {
      return (
        error instanceof TemplateError &&
        /새 이름/.test(error.message) &&
        /타입|숫자|텍스트/.test(error.message)
      );
    },
  );
  assert.throws(() => render('${nope}', values), TemplateError);
  assert.throws(() => render('${1 / 0}', values), /0으로/);
});

test('counter 사용 여부를 식 안에서도 찾는다', () => {
  assert.equal(usesCounter('a_${counter}'), true);
  assert.equal(usesCounter('a_${counter + 1}'), true);
  assert.equal(usesCounter('a_${name}'), false);
});

const CONTEXT = { programIds: new Set<unknown>() };

function renamePipeline(template: string): Pipeline {
  const nodes = [
    { id: 'watch', type: 'watch', options: { folder: '/in' }, position: { x: 0, y: 0 } },
    { id: 'r', type: 'rename', options: { template }, position: { x: 0, y: 0 } },
  ];
  const edges = [{ from: 'watch', fromPort: 'out', to: 'r' }];

  return { schemaVersion: 1, id: 'p', name: 'p', nodes, edges } as Pipeline;
}

test('저장 전 검사가 식 오류를 차단한다', () => {
  const messages = (template: string) => {
    return runChecks(renamePipeline(template), CONTEXT).map(
      (result) => `${result.level}:${result.id}`,
    );
  };

  assert.deepEqual(messages('${upper(name)}_${counter}'), []);
  assert.deepEqual(messages('${year + 1}'), ['block:expression']);
  assert.deepEqual(messages('${nope(1)}'), ['block:expression']);
  assert.deepEqual(messages('${abs(1, 2)}'), ['block:expression']);
  assert.deepEqual(messages('${missing}'), ['block:expression']);
});
