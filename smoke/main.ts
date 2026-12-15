import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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

const CONTROL_PIPELINE = {
  schemaVersion: 1,
  id: 'control',
  name: '제어 노드',
  nodes: [
    { id: 'manual', type: 'manual', options: {}, position: { x: 0, y: 0 } },
    {
      id: 'wait',
      type: 'wait',
      options: { seconds: '0' },
      position: { x: 240, y: 0 },
    },
    {
      id: 'stop',
      type: 'stop',
      options: { status: 'success' },
      position: { x: 480, y: 0 },
    },
  ],
  edges: [
    { from: 'manual', fromPort: 'out', to: 'wait' },
    { from: 'wait', fromPort: 'error', to: 'stop' },
  ],
};

function evaluate(window: BrowserWindow, code: string): Promise<unknown> {
  return window.webContents.executeJavaScript(code);
}

async function checkControlNodes(window: BrowserWindow): Promise<void> {
  const checked = await evaluate(
    window,
    `(async () => {
      async function until(read) {
        const deadline = performance.now() + 5000;
        while (performance.now() < deadline) {
          const result = read();
          if (result) {
            return result;
          }
          await new Promise(requestAnimationFrame);
        }
        throw new Error('제어 노드 화면을 찾지 못했습니다');
      }

      const edit = await until(() => document.querySelector('button[aria-label="제어 노드 편집"]'));
      edit.click();
      const wait = await until(() => document.querySelector('.react-flow__node[data-id="wait"]'));
      const stop = await until(() => document.querySelector('.react-flow__node[data-id="stop"]'));
      wait.click();
      const delayInput = await until(() => [...document.querySelectorAll('label')].find(
        (label) => label.textContent.includes('대기 시간(초)'),
      )?.querySelector('input'));
      const themes = [];

      for (const theme of ['light', 'dark']) {
        await window.tagIn.changePreferences({ theme });
        await until(() => document.documentElement.classList.contains('dark') === (theme === 'dark'));
        themes.push(delayInput.value === '0' && delayInput.getBoundingClientRect().width > 0);
      }

      return [
        ...themes,
        wait.querySelector('[data-handleid="error"]') !== null,
        stop.querySelector('.react-flow__handle.source') === null,
      ];
    })()`,
  );

  assert.deepEqual(checked, [true, true, true, true]);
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
        const state = document.querySelector('[data-testid="dashboard"]');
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

  await checkControlNodes(window);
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
const pipelines = join(userData, 'pipelines');

mkdirSync(pipelines);
writeFileSync(join(pipelines, 'control.json'), JSON.stringify(CONTROL_PIPELINE));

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
