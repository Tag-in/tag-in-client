import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { app, type BrowserWindow } from 'electron';
import { prepareApp } from '../src/main/app/prepare.ts';
import { registerAppScheme } from '../src/main/app/protocol.ts';
import { createWindow } from '../src/main/app/window.ts';
import { APP_INFO_CHANNEL, type AppInfo } from '../src/shared/ipc/index.ts';

const TIMEOUT_MS = 60_000;

const RAW_PRELOAD = join(import.meta.dirname, 'raw-preload.cjs');

function evaluate(window: BrowserWindow, code: string): Promise<unknown> {
  return window.webContents.executeJavaScript(code);
}

async function checkScreen(): Promise<void> {
  const window = await createWindow({ show: false });

  const nodeGlobals = await evaluate(window, '[typeof require, typeof process]');
  assert.deepEqual(nodeGlobals, ['undefined', 'undefined']);

  const info = await evaluate(window, 'window.tagIn.appInfo()');
  assert.match((info as AppInfo).sqliteVersion, /^3\./);

  const empty = await evaluate(
    window,
    `new Promise((resolve) => {
      const read = () => {
        const state = document.querySelector('[data-testid="empty-pipelines"]');
        state ? resolve(true) : requestAnimationFrame(read);
      };
      read();
    })`,
  );
  assert.equal(empty, true);

  const styles = await evaluate(
    window,
    `(() => {
      const nonce = document.querySelector('meta[name="csp-nonce"]').content;
      const apply = (name, value) => {
        const style = document.createElement('style');
        style.nonce = value;
        style.textContent = 'body { ' + name + ': 1; }';
        document.head.append(style);
        return getComputedStyle(document.body).getPropertyValue(name);
      };
      const script = document.createElement('script');
      script.textContent = 'window.inlineScriptRan = true';
      document.head.append(script);
      return [apply('--allowed', nonce), apply('--blocked', ''), window.inlineScriptRan ?? false];
    })()`,
  );
  assert.deepEqual(styles, ['1', '', false]);

  const evaluation = await evaluate(
    window,
    `fetch('https://example.com').then(() => 'loaded', () => 'blocked')`,
  );
  assert.equal(evaluation, 'blocked');

  const opened = await evaluate(window, `window.open('https://example.com') === null`);
  assert.equal(opened, true);

  const before = window.webContents.getURL();
  await evaluate(window, `location.href = 'https://example.com'`);
  await delay(500);
  assert.equal(window.webContents.getURL(), before);
}

async function checkRejections(): Promise<void> {
  const invoke = `window.raw.invoke('${APP_INFO_CHANNEL}'`;
  const trusted = await createWindow({ show: false, preload: RAW_PRELOAD });

  await evaluate(trusted, `${invoke})`);
  await assert.rejects(evaluate(trusted, `${invoke}, 'extra')`));

  const foreign = await createWindow({
    show: false,
    preload: RAW_PRELOAD,
    url: 'data:text/html,foreign',
  });

  await assert.rejects(evaluate(foreign, `${invoke})`), /발신자/);
}

async function run(): Promise<void> {
  await app.whenReady();

  await prepareApp();
  await checkScreen();
  await checkRejections();
}

const userData = mkdtempSync(join(tmpdir(), 'tag-in-smoke-'));

app.setPath('userData', userData);
registerAppScheme();

setTimeout(() => {
  console.error('smoke: 시간 초과');
  app.exit(1);
}, TIMEOUT_MS);

run().then(
  () => {
    console.log('smoke: 통과');
    app.exit(0);
  },
  (error: unknown) => {
    console.error(error);
    app.exit(1);
  },
);
