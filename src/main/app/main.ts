import { app, BrowserWindow } from 'electron';
import { prepareApp } from './prepare.ts';
import { registerAppScheme } from './protocol.ts';
import { createTray } from './tray.ts';
import { createWindow } from './window.ts';

async function openWindow(): Promise<void> {
  const [window] = BrowserWindow.getAllWindows();

  if (window === undefined) {
    await createWindow();

    return;
  }

  if (window.isMinimized()) {
    window.restore();
  }

  window.show();
  window.focus();
}

function showWindow(): void {
  openWindow().catch((error: unknown) => console.error(error));
}

async function start(): Promise<void> {
  await app.whenReady();

  const monitoring = await prepareApp();

  createTray(monitoring, showWindow);
  app.on('second-instance', showWindow);
  app.on('activate', showWindow);

  await openWindow();
}

function launch(): void {
  app.on('window-all-closed', () => {});
  registerAppScheme();

  start().catch((error: unknown) => {
    console.error(error);
    app.exit(1);
  });
}

if (app.requestSingleInstanceLock()) {
  launch();
} else {
  app.quit();
}
