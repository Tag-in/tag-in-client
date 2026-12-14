import { app } from 'electron';
import { prepareApp } from './prepare.ts';
import { registerAppScheme } from './protocol.ts';
import { createWindow } from './window.ts';

async function start(): Promise<void> {
  await app.whenReady();

  prepareApp();
  await createWindow();
}

registerAppScheme();

start().catch((error: unknown) => {
  console.error(error);
  app.exit(1);
});
