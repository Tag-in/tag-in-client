import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { contrastRatio, parseColor } from '../src/shared/color/index.ts';

const MIN_TEXT_RATIO = 4.5;

const STYLES = readFileSync(new URL('../src/renderer/styles.css', import.meta.url), 'utf8');

const TEXT_PAIRS: [string, string][] = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['destructive-foreground', 'destructive'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'card'],
  ['muted-foreground', 'muted'],
  ['sidebar-foreground', 'sidebar'],
  ['sidebar-accent-foreground', 'sidebar-accent'],
  ['success', 'background'],
  ['success', 'card'],
  ['warning', 'background'],
  ['warning', 'card'],
  ['info', 'background'],
  ['info', 'card'],
  ['destructive', 'background'],
  ['destructive', 'card'],
];

function tokensOf(selectorPattern: string): Map<string, string> {
  const block = new RegExp(`^${selectorPattern}\\s*\\{([^}]*)\\}`, 'm').exec(STYLES);

  assert.notEqual(block, null, `${selectorPattern} 블록이 없다`);

  const body = block?.[1] ?? '';
  const tokens = new Map<string, string>();

  for (const match of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    tokens.set(match[1], match[2]);
  }

  return tokens;
}

function colorOf(tokens: Map<string, string>, name: string) {
  const text = tokens.get(name);

  assert.notEqual(text, undefined, `--${name} 토큰이 없다`);

  const color = parseColor(text ?? '');

  assert.notEqual(color, undefined, `--${name}의 색 형식을 읽지 못했다: ${text}`);

  return color;
}

function assertThemeContrast(tokens: Map<string, string>): void {
  for (const [foreground, background] of TEXT_PAIRS) {
    const front = colorOf(tokens, foreground);
    const back = colorOf(tokens, background);

    assert.ok(front !== undefined && back !== undefined);

    const ratio = contrastRatio(front, back);

    assert.ok(
      ratio >= MIN_TEXT_RATIO,
      `${foreground} / ${background} 대비가 ${ratio.toFixed(2)}:1이다 (${MIN_TEXT_RATIO}:1 이상이어야 한다)`,
    );
  }
}

test('대비 계산이 알려진 값과 맞는다', () => {
  const black = parseColor('#000000');
  const white = parseColor('#ffffff');
  const oklchWhite = parseColor('oklch(1 0 0)');

  assert.ok(black !== undefined && white !== undefined && oklchWhite !== undefined);
  assert.ok(Math.abs(contrastRatio(black, white) - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio(oklchWhite, white) - 1) < 0.01);
  assert.equal(parseColor('red'), undefined);
});

test('라이트 테마의 글자 대비는 4.5:1 이상이다', () => {
  assertThemeContrast(tokensOf(':root,\\s*\\.light'));
});

test('다크 테마의 글자 대비는 4.5:1 이상이다', () => {
  const light = tokensOf(':root,\\s*\\.light');
  const dark = new Map([...light, ...tokensOf('\\.dark')]);

  assertThemeContrast(dark);
});
