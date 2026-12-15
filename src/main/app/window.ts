import { join } from 'node:path';
import { BrowserWindow, nativeTheme } from 'electron';
import type { Library } from '../engine/library/index.ts';
import { APP_URL } from './app-url.ts';
import { confirmDiscard } from './dialogs.ts';

const PRELOAD = join(import.meta.dirname, '../../../dist/preload/preload.cjs');

const DEFAULT_SIZE = { width: 1200, height: 800 };

export type WindowMemory = Pick<Library, 'windowSize' | 'saveWindowSize'>;

export interface WindowOptions {
  show?: boolean;
  preload?: string;
  url?: string;
  memory?: WindowMemory;
}

export async function createWindow(options: WindowOptions = {}): Promise<BrowserWindow> {
  const { show = true, preload = PRELOAD, url = APP_URL, memory } = options;
  const size = memory?.windowSize() ?? DEFAULT_SIZE;

  const window = new BrowserWindow({
    ...size,
    minWidth: 800,
    minHeight: 560,
    autoHideMenuBar: true,
    show,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0a0a0a' : '#ffffff',
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  window.webContents.on('will-prevent-unload', (event) => {
    if (confirmDiscard(window)) {
      event.preventDefault();
    }
  });

  window.on('resized', () => {
    const { width, height } = window.getNormalBounds();

    memory?.saveWindowSize({ width, height }).catch((error: unknown) => console.error(error));
  });

  await window.loadURL(url);

  return window;
}
