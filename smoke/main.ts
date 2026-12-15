import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { app, type BrowserWindow } from 'electron';
import { runManually } from '../src/main/app/manual-run.ts';
import { prepareApp } from '../src/main/app/prepare.ts';
import { registerAppScheme } from '../src/main/app/protocol.ts';
import { createWindow } from '../src/main/app/window.ts';
import { APP_INFO_CHANNEL, type AppInfo } from '../src/shared/ipc/index.ts';

const TIMEOUT_MS = 60_000;

const RAW_PRELOAD = join(import.meta.dirname, 'raw-preload.cjs');

const FUNCTION_PIPELINE = {
  schemaVersion: 1,
  id: 'function',
  name: '함수 예제',
  nodes: [
    {
      id: 'function',
      type: 'function',
      options: { parameters: { greeting: 'text' } },
      position: { x: 0, y: 0 },
    },
    {
      id: 'return',
      type: 'return',
      options: { value: 'greeting' },
      position: { x: 240, y: 0 },
    },
  ],
  edges: [{ from: 'function', fromPort: 'out', to: 'return' }],
};

const sampleDir = mkdtempSync(join(tmpdir(), 'tag-in-smoke-input-'));

const CONTROL_PIPELINE = {
  schemaVersion: 1,
  id: 'control',
  name: '제어 노드',
  nodes: [
    { id: 'manual', type: 'manual', options: {}, position: { x: 0, y: 0 } },
    {
      id: 'call',
      type: 'call',
      options: { pipeline: 'function', arguments: { greeting: '"안녕"' } },
      position: { x: 240, y: 130 },
    },
    {
      id: 'loop',
      type: 'forEach',
      options: { source: 'range', from: '0', to: '2', itemName: 'item', indexName: 'index' },
      position: { x: 240, y: 0 },
    },
    {
      id: 'wait',
      type: 'wait',
      options: { seconds: '3600' },
      position: { x: 480, y: 0 },
    },
    {
      id: 'copy',
      type: 'copy',
      options: { folder: sampleDir },
      position: { x: 480, y: 150 },
    },
    {
      id: 'zip',
      type: 'zip',
      options: { folder: sampleDir },
      position: { x: 720, y: 150 },
    },
    {
      id: 'unzip',
      type: 'unzip',
      options: { folder: sampleDir },
      position: { x: 960, y: 150 },
    },
    {
      id: 'stop',
      type: 'stop',
      options: { status: 'success' },
      position: { x: 720, y: 0 },
    },
  ],
  edges: [
    { from: 'manual', fromPort: 'out', to: 'call' },
    { from: 'call', fromPort: 'out', to: 'loop' },
    { from: 'loop', fromPort: 'body', to: 'wait' },
    { from: 'loop', fromPort: 'done', to: 'copy' },
    { from: 'copy', fromPort: 'out', to: 'zip' },
    { from: 'zip', fromPort: 'out', to: 'unzip' },
    { from: 'unzip', fromPort: 'out', to: 'stop' },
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
      const loop = await until(() => document.querySelector('.react-flow__node[data-id="loop"]'));
      loop.click();
      await until(() => [...document.querySelectorAll('label')].some(
        (label) => label.textContent.includes('시작값') && label.querySelector('input')?.value === '0',
      ));
      const wait = await until(() => document.querySelector('.react-flow__node[data-id="wait"]'));
      const stop = await until(() => document.querySelector('.react-flow__node[data-id="stop"]'));
      wait.click();
      const delayInput = await until(() => [...document.querySelectorAll('label')].find(
        (label) => label.textContent.includes('대기 시간(초)'),
      )?.querySelector('input'));
      const themes = [];
      const call = await until(() => document.querySelector('.react-flow__node[data-id="call"]'));

      call.click();
      const argument = await until(() => [...document.querySelectorAll('label')].find(
        (label) => label.textContent.includes('greeting'),
      )?.querySelector('input'));

      const target = document.querySelector('[aria-label="함수 파이프라인"]');
      const visibleArgument = argument.value === '"안녕"' && target?.textContent.includes('함수 예제');

      for (const theme of ['light', 'dark']) {
        await window.tagIn.changePreferences({ theme });
        await until(() => document.documentElement.classList.contains('dark') === (theme === 'dark'));
        themes.push(delayInput.value === '3600' && argument.getBoundingClientRect().width > 0);
      }

      const copy = await until(() => document.querySelector('.react-flow__node[data-id="copy"]'));

      copy.click();

      const collision = await until(() => document.querySelector('[aria-label="같은 이름이 있을 때"]'));
      const createFolder = document.querySelector('[aria-label="대상 폴더 자동 생성"]');
      const preservePath = document.querySelector('[aria-label="감시 폴더 기준 상대 경로 보존"]');

      const copyChecks = [
        collision.textContent.includes('자동 번호 추가'),
        createFolder?.getAttribute('aria-checked') === 'false',
        preservePath?.getAttribute('aria-checked') === 'false',
      ];

      const zip = await until(() => document.querySelector('.react-flow__node[data-id="zip"]'));
      const unzip = await until(() => document.querySelector('.react-flow__node[data-id="unzip"]'));

      zip.click();

      const level = await until(() => document.querySelector('[aria-label="압축 수준"]'));
      const password = document.querySelector('input[type="password"]');

      return [
        level.textContent.includes('기본값'),
        password !== null,
        unzip.querySelector('[data-handleid="out"]') !== null,
        ...copyChecks,
        ...themes,
        visibleArgument,
        loop.querySelector('[data-handleid="body"]') !== null,
        loop.querySelector('[data-handleid="done"]') !== null,
        wait.querySelector('[data-handleid="error"]') !== null,
        stop.querySelector('.react-flow__handle.source') === null,
      ];
    })()`,
  );

  assert.deepEqual(checked, Array(13).fill(true));
}

async function checkRunningLoop(window: BrowserWindow): Promise<void> {
  const result = await evaluate(
    window,
    `(async () => {
      async function until(read) {
        const deadline = performance.now() + 5000;
        while (performance.now() < deadline) {
          const found = read();
          if (found) {
            return found;
          }
          await new Promise(requestAnimationFrame);
        }
        throw new Error('실행 중 정지 화면을 찾지 못했습니다');
      }

      const history = await until(() => [...document.querySelectorAll('button')].find(
        (button) => button.textContent.trim() === '실행 기록' || button.getAttribute('aria-label') === '실행 기록',
      ));
      history.click();
      const queue = await until(() => document.querySelector('[aria-label="대기열"]'));
      const stop = await until(() => [...queue.querySelectorAll('button')].find(
        (button) => button.textContent.trim() === '정지',
      ));
      const elapsed = await until(() => queue.textContent.includes('경과 00:'));
      stop.click();
      await until(() => !document.querySelector('[aria-label="대기열"]'));

      return elapsed;
    })()`,
  );

  assert.equal(result, true);

  const [item] = (await evaluate(
    window,
    "window.tagIn.listRuns(1, { pipelineId: 'control' })",
  )) as { status: string; error: string }[];

  assert.equal(item.status, 'failed');
  assert.match(item.error, /취소/);
}

async function checkScreen(startLoop: () => Promise<void>): Promise<void> {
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
  await startLoop();
  await checkRunningLoop(window);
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

  const { library, monitoring } = await prepareApp();

  await library.addFolder(sampleDir);
  await monitoring.sync();
  await checkScreen(() => runManually(library, monitoring, 'control', [sample]));
  await checkRejections();
}

const userData = mkdtempSync(join(tmpdir(), 'tag-in-smoke-'));
const pipelines = join(userData, 'pipelines');
const sample = join(sampleDir, 'sample.txt');

mkdirSync(pipelines);
writeFileSync(sample, '반복 실행 시험');
writeFileSync(join(pipelines, 'control.json'), JSON.stringify(CONTROL_PIPELINE));
writeFileSync(join(pipelines, 'function.json'), JSON.stringify(FUNCTION_PIPELINE));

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
