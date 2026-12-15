import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import { handle } from '../src/main/app/ipc.ts';

type Listener = (event: unknown, ...args: unknown[]) => unknown;

function register(): Listener {
  let registered: Listener | undefined;

  const ipcMain = {
    handle: (_: string, listener: Listener) => {
      registered = listener;
    },
  };
  const schema = z.tuple([z.string()]);

  handle(ipcMain as Pick<IpcMain, 'handle'>, 'sample', schema, (name) => `ok ${name}`);

  assert.ok(registered);

  return registered;
}

function eventFrom(url: string, options = { isMainFrame: true }) {
  const frame = { url };
  const mainFrame = options.isMainFrame ? frame : { url };

  return { senderFrame: frame, sender: { mainFrame } };
}

const APP = 'app://tag-in/index.html';

test('앱 화면에서 온 올바른 인자는 처리한다', () => {
  const listener = register();

  assert.equal(listener(eventFrom(APP), '값'), 'ok 값');
});

test('스키마에 맞지 않는 인자를 거부한다', () => {
  const listener = register();
  const event = eventFrom(APP);

  assert.throws(() => listener(event, 1));
  assert.throws(() => listener(event));
  assert.throws(() => listener(event, '값', '더'));
});

const foreign = [
  eventFrom('https://example.com/index.html'),
  eventFrom('app://other/index.html'),
  eventFrom('file:///index.html'),
  eventFrom(APP, { isMainFrame: false }),
  { senderFrame: null, sender: { mainFrame: null } },
];

for (const [index, event] of foreign.entries()) {
  test(`허용하지 않는 발신자를 거부한다 (${index})`, () => {
    const listener = register();

    assert.throws(() => listener(event, '값'), /발신자/);
  });
}
