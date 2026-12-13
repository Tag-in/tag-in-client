import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const root = join(import.meta.dirname, '..');

const eslint = new ESLint({ cwd: root });

async function fsWriteErrors(code: string, file: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath: join(root, file) });

  assert.ok(result);
  assert.equal(result.fatalErrorCount, 0, '구문 오류 없이 린트돼야 규칙 결과를 믿을 수 있다');

  const errors = result.messages.filter((message) => message.ruleId === 'local/no-fs-write');

  return errors.length;
}

const bad = [
  "import { writeFile } from 'node:fs/promises';",
  "import { writeFileSync as w } from 'fs';",
  "import * as fs from 'node:fs'; fs.renameSync('a', 'b');",
  "import fs from 'fs'; fs.promises.unlink('a');",
  "import { promises } from 'node:fs'; promises.mkdir('a');",
  "import { promises as fsp } from 'fs'; fsp.rm('a');",
  "import * as fsp from 'node:fs/promises'; fsp.open('a', 'wx');",
  "import fs from 'node:fs'; const { copyFile } = fs;",
  "import fs from 'node:fs'; const { promises: { cp } } = fs;",
  "import fs from 'node:fs'; fs['writeFile']('a', '');",
  "import fs from 'node:fs'; const f = fs; f.createWriteStream('a');",
  "export { unlink } from 'node:fs';",
  "await import('fs');",
];

for (const code of bad) {
  test(`safe-fs 밖에서 거부: ${code}`, async () => {
    const errors = await fsWriteErrors(code, 'src/main/engine/pipeline.ts');

    assert.ok(errors > 0);
  });
}

test('읽기 API는 허용', async () => {
  const code = [
    "import { readFile, stat } from 'node:fs/promises';",
    "import * as fs from 'fs';",
    "import { realpath } from 'node:fs';",
    "fs.existsSync('a'); fs.promises.readdir('a'); realpath.native('a', () => {});",
    "await readFile('a'); await stat('a');",
  ].join('\n');

  const errors = await fsWriteErrors(code, 'src/main/engine/pipeline.ts');

  assert.equal(errors, 0);
});

const allowedFiles = [
  'src/main/engine/safe-fs.ts',
  'src/main/engine/safe-fs/move.ts',
  'src/main/engine/move.test.ts',
];

for (const file of allowedFiles) {
  test(`${file}에서는 허용`, async () => {
    const errors = await fsWriteErrors(bad.join('\n'), file);

    assert.equal(errors, 0);
  });
}
