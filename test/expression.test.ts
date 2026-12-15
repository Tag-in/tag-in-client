import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXPRESSION_LENGTH_LIMIT,
  ExpressionError,
  FUNCTIONS,
  NESTING_LIMIT,
  evaluate,
  evaluateTemplate,
  parseExpression,
  parseTemplate,
  renderTemplate,
  templateProblem,
  type Environment,
  type Value,
} from '../src/shared/expression/index.ts';

const environment: Environment = {
  variables: {
    name: '보고서',
    count: 3,
    ready: true,
    taken: '2026-03-04',
    nothing: null,
  },
  now: new Date(2026, 5, 15, 9, 30, 5),
};

function run(source: string): Value {
  return evaluate(parseExpression(source), environment);
}

function failure(source: string): ExpressionError {
  try {
    run(source);
  } catch (error) {
    assert.ok(error instanceof ExpressionError);

    return error;
  }

  throw new Error(`오류가 나야 합니다: ${source}`);
}

test('내장 함수는 42개다', () => {
  assert.equal(Object.keys(FUNCTIONS).length, 42);
});

test('연산자 우선순위와 결합을 따른다', () => {
  assert.equal(run('1 + 2 * 3'), 7);
  assert.equal(run('(1 + 2) * 3'), 9);
  assert.equal(run('10 - 4 - 3'), 3);
  assert.equal(run('-2 * -3'), 6);
  assert.equal(run('7 % 4'), 3);
  assert.equal(run('1 < 2 == true'), true);
  assert.equal(run('true || false && false'), true);
  assert.equal(run('!false && true'), true);
});

test('조건식은 중첩할 수 있다', () => {
  assert.equal(run('count > 5 ? "큼" : count > 2 ? "중간" : "작음"'), '중간');
});

test('텍스트 리터럴은 이스케이프를 읽는다', () => {
  assert.equal(run('"a\\"b\\n"'), 'a"b\n');
  assert.equal(run("'x\\\\y'"), 'x\\y');
});

test('&&와 ||는 단락 평가한다', () => {
  assert.equal(run('false && 1 / 0 == 1'), false);
  assert.equal(run('true || 1 / 0 == 1'), true);
});

test('타입이 다르면 오류다', () => {
  assert.equal(failure('1 + "1"').kind, 'type');
  assert.equal(failure('"a" == 1').kind, 'type');
  assert.equal(failure('!1').kind, 'type');
  assert.equal(failure('true < false').kind, 'type');
  assert.equal(failure('1 ? 2 : 3').kind, 'type');
  assert.equal(failure('1 && true').kind, 'type');
});

test('같은 타입끼리는 비교하고 텍스트는 사전순이다', () => {
  assert.equal(run('"a" < "b"'), true);
  assert.equal(run('"a" == "a"'), true);
  assert.equal(run('none == none'), true);
  assert.equal(run('now() == now()'), true);
  assert.equal(run('addDays(now(), 1) > now()'), true);
});

test('0으로 나누기와 숫자가 아닌 결과는 오류다', () => {
  assert.equal(failure('1 / 0').kind, 'zero');
  assert.equal(failure('1 % 0').kind, 'zero');
  assert.equal(failure('10 ** 2').kind, 'syntax');
});

test('모르는 변수와 함수는 오류이고 없음은 명시할 때만 쓴다', () => {
  assert.equal(failure('missing').kind, 'variable');
  assert.equal(failure('nope(1)').kind, 'function');
  assert.equal(run('none'), null);
  assert.equal(run('nothing'), null);
});

test('문법 오류는 위치를 알려 준다', () => {
  assert.equal(failure('').kind, 'syntax');
  assert.equal(failure('1 +').kind, 'syntax');
  assert.equal(failure('(1').kind, 'syntax');
  assert.equal(failure('"abc').kind, 'syntax');
  assert.equal(failure('1 2').at, 2);
  assert.equal(failure('abs(1,').kind, 'syntax');
});

test('수학 함수', () => {
  assert.equal(run('abs(-3)'), 3);
  assert.equal(run('round(2.5)'), 3);
  assert.equal(run('round(-2.5)'), -3);
  assert.equal(run('round(3.14159, 2)'), 3.14);
  assert.equal(run('floor(2.9)'), 2);
  assert.equal(run('ceil(2.1)'), 3);
  assert.equal(run('min(2, 5)'), 2);
  assert.equal(run('max(2, 5)'), 5);
  assert.equal(run('clamp(9, 1, 5)'), 5);
  assert.equal(failure('clamp(1, 5, 1)').kind, 'range');
  assert.equal(failure('round(1, 1.5)').kind, 'range');
});

test('문자열 함수', () => {
  assert.equal(run('len("한글abc")'), 5);
  assert.equal(run('upper("abc")'), 'ABC');
  assert.equal(run('lower("ABC")'), 'abc');
  assert.equal(run('trim("  a ")'), 'a');
  assert.equal(run('replace("a-b-c", "-", "$&")'), 'a$&b$&c');
  assert.equal(run('substr("abcdef", 2)'), 'cdef');
  assert.equal(run('substr("abcdef", 1, 3)'), 'bcd');
  assert.equal(run('contains("보고서.pdf", "고서")'), true);
  assert.equal(run('startsWith("abc", "ab")'), true);
  assert.equal(run('endsWith("abc", "bc")'), true);
  assert.equal(run('padStart("7", 3, "0")'), '007');
  assert.equal(failure('substr("abc", 5)').kind, 'range');
  assert.equal(failure('substr("abc", 1, 9)').kind, 'range');
  assert.equal(failure('replace("a", "", "b")').kind, 'range');
  assert.equal(failure('padStart("a", 5, "")').kind, 'range');
});

test('날짜 함수', () => {
  assert.equal(run('formatDate(now(), "YYYY/MM/DD HH:mm:ss")'), '2026/06/15 09:30:05');
  assert.equal(
    run('formatDate(parseDate("2026-03-04", "YYYY-MM-DD"), "DD.MM.YYYY")'),
    '04.03.2026',
  );
  assert.equal(
    run('formatDate(addDays(parseDate(taken, "YYYY-MM-DD"), 30), "YYYY-MM-DD")'),
    '2026-04-03',
  );
  assert.equal(failure('parseDate("2026-02-30", "YYYY-MM-DD")').kind, 'range');
  assert.equal(failure('parseDate("26-02-03", "YYYY-MM-DD")').kind, 'range');
  assert.equal(failure('parseDate("2026", "YYYY")').kind, 'range');
  assert.equal(failure('addDays(now(), 1.5)').kind, 'range');
});

test('정규식 함수', () => {
  assert.equal(run('matches("보고서_2026", "\\\\d{4}")'), true);
  assert.equal(run('regexReplace("a1b22", "\\\\d+", "#")'), 'a#b#');
  assert.equal(failure('matches("a", "(")').kind, 'range');
  assert.equal(failure(`matches("a", "${'a'.repeat(201)}")`).kind, 'limit');
});

test('형 변환 함수', () => {
  assert.equal(run('number("12")'), 12);
  assert.equal(run('number("-1.5")'), -1.5);
  assert.equal(run('text(12)'), '12');
  assert.equal(run('text(now())'), '2026-06-15 09:30:05');
  assert.equal(run('bool("true")'), true);
  assert.equal(run('bool(0)'), false);
  assert.equal(failure('number("a")').kind, 'type');
  assert.equal(failure('bool("x")').kind, 'type');
  assert.equal(failure('text(none)').kind, 'type');
});

test('인자 개수와 타입이 다르면 오류다', () => {
  assert.equal(failure('abs()').kind, 'argument');
  assert.equal(failure('abs(1, 2)').kind, 'argument');
  assert.equal(failure('abs("a")').kind, 'type');
  assert.equal(failure('upper(1)').kind, 'type');
});

test('상한을 넘으면 오류다', () => {
  assert.equal(failure('1'.repeat(EXPRESSION_LENGTH_LIMIT + 1)).kind, 'limit');

  const deep = `${'('.repeat(NESTING_LIMIT + 2)}1${')'.repeat(NESTING_LIMIT + 2)}`;
  assert.equal(failure(deep).kind, 'limit');
});

test('템플릿은 글자와 식을 이어 붙인다', () => {
  const text = renderTemplate(
    '${upper(name)}_${count + 1}-${formatDate(now(), "YYYY")}',
    environment,
  );

  assert.equal(text, '보고서_4-2026');
});

test('템플릿에서 ${는 $${로 쓴다', () => {
  assert.equal(renderTemplate('$${name}', environment), '${name}');
  assert.equal(renderTemplate('가격 $5 ${count}', environment), '가격 $5 3');
});

test('식 하나뿐인 템플릿은 타입을 유지한다', () => {
  assert.equal(evaluateTemplate('${count * 2}', environment), 6);
  assert.equal(evaluateTemplate('${ready}', environment), true);
  assert.equal(evaluateTemplate('값 ${count}', environment), '값 3');
  assert.equal(evaluateTemplate('', environment), '');
});

test('템플릿의 텍스트 리터럴 안 }는 식을 닫지 않는다', () => {
  assert.equal(renderTemplate('${"}" + name}', environment), '}보고서');
});

test('템플릿 오류는 전체 문자열 기준 위치를 담는다', () => {
  assert.throws(
    () => renderTemplate('abc ${}', environment),
    (error: unknown) => {
      return error instanceof ExpressionError && error.kind === 'syntax' && error.at === 6;
    },
  );
  assert.throws(() => renderTemplate('abc ${name', environment), /'}'/);
  assert.throws(
    () => renderTemplate('${nothing}', environment),
    (error: unknown) => {
      return error instanceof ExpressionError && error.kind === 'type';
    },
  );
  assert.throws(
    () => renderTemplate('ab ${1 + "a"}', environment),
    (error: unknown) => {
      return error instanceof ExpressionError && error.kind === 'type' && error.at === 7;
    },
  );
});

test('parseTemplate는 글자와 식 조각으로 나눈다', () => {
  const parts = parseTemplate('a${count}b');

  assert.deepEqual(
    parts.map((part) => part.kind),
    ['text', 'expression', 'text'],
  );
});

test('정적 검사는 파일 없이 알 수 있는 오류를 잡는다', () => {
  const types = { name: 'text', count: 'number' } as const;

  assert.equal(templateProblem('${upper(name)}_${count + 1}', types), undefined);
  assert.equal(templateProblem('${missing}', types)?.kind, 'variable');
  assert.equal(templateProblem('${nope(1)}', types)?.kind, 'function');
  assert.equal(templateProblem('${abs(name)}', types)?.kind, 'type');
  assert.equal(templateProblem('${abs(1, 2)}', types)?.kind, 'argument');
  assert.equal(templateProblem('${1 + "a"}', types)?.kind, 'type');
  assert.equal(templateProblem('${count +}', types)?.kind, 'syntax');
  assert.equal(templateProblem('$${missing}', types), undefined);
});

test('목록과 맵 리터럴을 만들고 인덱싱한다', () => {
  assert.deepEqual(run('[1, 2, 3]'), [1, 2, 3]);
  assert.equal(run('[10, 20, 30][1]'), 20);
  assert.equal(run('{"a": 1, "b": 2}["b"]'), 2);
  assert.equal(run('{"a": {"b": 7}}.a.b'), 7);
  assert.deepEqual(run('[]'), []);
  assert.equal((run('{}') as Map<string, Value>).size, 0);
});

test('목록과 맵은 값 전체로 비교한다', () => {
  assert.equal(run('[1, [2]] == [1, [2]]'), true);
  assert.equal(run('[1, 2] != [1, 3]'), true);
  assert.equal(run('{"a": 1} == {"a": 1}'), true);
  assert.equal(failure('[1] < [2]').kind, 'type');
});

test('범위 밖 번호와 없는 키는 오류다', () => {
  assert.equal(failure('[1][1]').kind, 'range');
  assert.equal(failure('[1][-1]').kind, 'range');
  assert.equal(failure('{"a": 1}["b"]').kind, 'range');
  assert.equal(failure('{"a": 1}.b').kind, 'range');
  assert.equal(failure('[1]["a"]').kind, 'type');
  assert.equal(failure('{1: 2}').kind, 'type');
});

test('목록을 글자로 바꾸려면 text()를 쓴다', () => {
  assert.equal(run('text([1, "a"])'), '[1,"a"]');
  assert.equal(run('text({"a": [true]})'), '{"a":[true]}');
  assert.equal(failure('"x" + [1]').kind, 'type');
});

test('식 안의 맵 리터럴은 템플릿 중괄호와 겹치지 않는다', () => {
  assert.equal(renderTemplate('값 ${{"a": 5}.a}', environment), '값 5');
});

test('목록 크기 상한을 넘으면 오류다', () => {
  const big: Value = Array.from({ length: 10001 }, () => 0);
  const crowded: Environment = { ...environment, variables: { big } };

  assert.throws(() => evaluate(parseExpression('big'), crowded), ExpressionError);
});

test('목록 함수는 새 값을 돌려준다', () => {
  assert.equal(run('len([1, 2, 3])'), 3);
  assert.equal(run('len({"a": 1})'), 1);
  assert.deepEqual(run('push([1], 2)'), [1, 2]);
  assert.equal(run('get([5, 6], 3, 0)'), 0);
  assert.equal(failure('get([5], 3)').kind, 'range');
  assert.deepEqual(run('slice([1, 2, 3, 4], 1, 3)'), [2, 3]);
  assert.deepEqual(run('slice([1, 2, 3, 4], -2)'), [3, 4]);
  assert.deepEqual(run('sort([3, 1, 2])'), [1, 2, 3]);
  assert.deepEqual(run('sort(["b", "a"])'), ['a', 'b']);
  assert.equal(failure('sort([1, "a"])').kind, 'type');
  assert.deepEqual(run('reverse([1, 2])'), [2, 1]);
  assert.equal(run('indexOf([[1], [2]], [2])'), 1);
  assert.equal(run('indexOf([1], 9)'), -1);
  assert.equal(run('join([1, "a", true], "-")'), '1-a-true');
  assert.deepEqual(run('range(0, 5, 2)'), [0, 2, 4]);
  assert.deepEqual(run('range(3, 0, -1)'), [3, 2, 1]);
  assert.equal(failure('range(0, 20000)').kind, 'limit');
  assert.equal(failure('range(0, 3, 0)').kind, 'argument');
});

test('맵 함수는 새 값을 돌려준다', () => {
  assert.deepEqual(run('keys({"a": 1, "b": 2})'), ['a', 'b']);
  assert.deepEqual(run('values({"a": 1, "b": 2})'), [1, 2]);
  assert.equal(run('has({"a": 1}, "a")'), true);
  assert.equal(run('get({"a": 1}, "b", 9)'), 9);
  assert.equal(run('put({"a": 1}, "b", 2)["b"]'), 2);
  assert.equal(run('has(remove({"a": 1}, "a"), "a")'), false);
});

test('split과 난수 함수', () => {
  assert.deepEqual(run('split("a,b,c", ",")'), ['a', 'b', 'c']);
  assert.deepEqual(run('split("한글", "")'), ['한', '글']);

  const fixed: Environment = { ...environment, random: () => 0.5 };

  assert.equal(evaluate(parseExpression('random()'), fixed), 0.5);
  assert.equal(evaluate(parseExpression('randomInt(1, 10)'), fixed), 6);
  assert.equal(failure('randomInt(5, 1)').kind, 'argument');

  const draw = run('random()') as number;

  assert.ok(draw >= 0 && draw < 1);
});
