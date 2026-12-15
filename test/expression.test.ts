import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluate, isRule, type FileFacts } from '../src/main/engine/condition/index.ts';
import { expressionProblem } from '../src/shared/condition/index.ts';

const now = new Date(2026, 5, 15, 12);

const facts: FileFacts = {
  name: '6월 영수증.PDF'.normalize('NFD'),
  extension: 'PDF',
  kind: '문서',
  folder: '업무/2026',
  size: 2 * 1024 * 1024,
  createdAt: new Date(2026, 0, 10, 12),
  modifiedAt: new Date(2026, 5, 14, 12),
};

const cases: [string, boolean][] = [
  ['kind == "문서" && (name matches /영수증|invoice/ || size > 10MB)', true],
  ['kind != "문서"', false],
  ['ext == ".pdf"', true],
  ['ext in ["jpg", ".pdf"]', true],
  ['ext in ["jpg", "png"]', false],
  ['name contains "영수증"', true],
  ["name.startsWith('6월')", true],
  ['name endsWith ".pdf"', true],
  ['stem == "6월 영수증"', true],
  ['!name.startsWith("임시")', true],
  ['size >= 2MB && size < 2.5mb', true],
  ['size > 2048KB', false],
  ['size in [1, 2097152]', true],
  ['age(modified) < 7 && age(created) > 100', true],
  ['modified >= "2026-06-14" && created < "2026-02-01"', true],
  ['"2026-06-14" == modified', true],
  ['modified > created', true],
  ['size < 1 || size > 1 && kind == "음악"', false],
  ['(size < 1 || size > 1) && kind == "문서"', true],
  ['name matches /[/]|\\d월/', true],
  ['name contains "\\"따옴표\\""', false],
  ['folder.startsWith("업무/") && folder != "업무"', true],
];

test('조건식의 결과', () => {
  for (const [source, expected] of cases) {
    const rule = { op: 'expression' as const, source };

    assert.equal(expressionProblem(source), undefined, source);
    assert.ok(isRule(rule), source);
    assert.equal(evaluate(rule, facts, now), expected, source);
  }
});

const problems: [string, RegExp][] = [
  ['', /값이 필요합니다/],
  ['kind = "문서"', /6번째 글자: .*==/],
  ['kind == 문서', /9번째 글자/],
  ['kind == "문서', /따옴표/],
  ['title == "a"', /모르는 이름/],
  ['size', /비교 방법/],
  ['size == "10"', /종류가 다른/],
  ['size contains "1"', /글자에만/],
  ['name > "a"', /크고 작음/],
  ['modified > "2026-02-30"', /날짜는/],
  ['age(size) > 1', /created, modified, taken/],
  ['name matches "a"', /정규식/],
  ['name matches /(/', /정규식이 잘못/],
  ['size > 1 size < 2', /&& 또는/],
  ['(size > 1', /'\)'가 필요/],
  [`${'!'.repeat(30)}size > 1`, /단계까지/],
  [`size > 1${' '.repeat(1000)}`, /1000자까지/],
  ['process.exit(1)', /모르는 이름/],
  ['constructor == "a"', /모르는 이름/],
];

test('잘못된 조건식은 위치와 이유를 알리고 거부한다', () => {
  for (const [source, message] of problems) {
    assert.match(expressionProblem(source) ?? '', message, source);
    assert.equal(isRule({ op: 'expression', source }), false, source);
  }
});

test('조건식 규칙을 다른 규칙과 섞는다', () => {
  const rule = {
    op: 'not' as const,
    rule: { op: 'expression' as const, source: 'kind == "음악"' },
  };

  assert.ok(isRule(rule));
  assert.equal(evaluate(rule, facts, now), true);
});
