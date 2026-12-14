import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const root = join(import.meta.dirname, '..');

const eslint = new ESLint({ cwd: root });

async function brokenRules(code: string, file: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath: join(root, file) });

  assert.ok(result);
  assert.equal(result.fatalErrorCount, 0);

  return result.messages.map((message) => message.ruleId);
}

const rejected: [string, string][] = [
  ['local/no-comments', 'export const value = 1; // why'],
  ['local/no-comments', '/* eslint-disable */\nexport const value = 1;'],
  ['curly', 'export function run(flag: boolean) { if (flag) return; }'],
  ['id-length', 'export const n = 1;'],
  ['no-nested-ternary', 'export const pick = (a1: boolean) => (a1 ? 1 : a1 ? 2 : 3);'],
  ['no-sequences', 'export const last = (1, 2);'],
  ['no-restricted-imports', "export { app } from 'electron';"],
  ['no-restricted-imports', "export { ipcMain } from 'electron/main';"],
];

for (const [rule, code] of rejected) {
  test(`린트 거부 (${rule}): ${code}`, async () => {
    const rules = await brokenRules(code, 'src/main/engine/sample.ts');

    assert.ok(rules.includes(rule));
  });
}

const crossings: [string, string][] = [
  ['src/shared/sample.ts', "export { join } from 'node:path';"],
  ['src/shared/sample.ts', "export { value } from '../main/sample.ts';"],
  ['src/preload/sample.ts', "export { value } from '../main/sample.ts';"],
  ['src/renderer/sample.ts', "export { ipcRenderer } from 'electron';"],
  ['src/renderer/sample.ts', "export { value } from '../main/sample.ts';"],
  ['src/main/sample.ts', "export { value } from '../renderer/sample.ts';"],
  ['src/main/engine/sample.ts', "export { value } from '../../app/ipc.ts';"],
];

for (const [file, code] of crossings) {
  test(`계층을 넘는 import 거부 (${file}): ${code}`, async () => {
    const rules = await brokenRules(code, file);

    assert.ok(rules.includes('no-restricted-imports'));
  });
}
