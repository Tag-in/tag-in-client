import { app, BrowserWindow } from 'electron';
import { prepareApp } from './prepare.ts';
import { registerAppScheme } from './protocol.ts';
import { createWindow } from './window.ts';

async function start(): Promise<void> {
  await app.whenReady();
  await prepareApp();
  await createWindow();
}

function focusWindow(): void {
  const [window] = BrowserWindow.getAllWindows();

  if (window === undefined) {
    return;
  }

  if (window.isMinimized()) {
    window.restore();
  }

  window.focus();
}

function launch(): void {
  app.on('second-instance', focusWindow);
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
