import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { APP_URL } from './app-url.ts';

const PRELOAD = join(import.meta.dirname, '../../../dist/preload/preload.cjs');

export interface WindowOptions {
  show?: boolean;
  preload?: string;
  url?: string;
}

export async function createWindow(options: WindowOptions = {}): Promise<BrowserWindow> {
  const { show = true, preload = PRELOAD, url = APP_URL } = options;

  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    show,
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  await window.loadURL(url);

  return window;
}
