import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { APP_URL } from './app-url.ts';
import { confirmDiscard } from './dialogs.ts';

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
    minWidth: 800,
    minHeight: 560,
    show,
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

  await window.loadURL(url);

  return window;
}
