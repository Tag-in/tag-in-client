import { dirname } from 'node:path';
import { app, Notification, shell } from 'electron';
import { createBatcher, summarizeNotices, type Notice } from '../engine/notification/index.ts';
import type { Effects } from '../engine/runner/index.ts';

const BATCH_DELAY_MS = 1500;
const APP_ID = 'io.github.tag-in.client';

export function createEffects(): Effects {
  if (process.platform === 'win32') {
    app.setAppUserModelId(APP_ID);
  }

  const show = createBatcher<Notice>((notices) => {
    const { title, message } = summarizeNotices(notices);

    new Notification({ title, body: message }).show();
  }, BATCH_DELAY_MS);

  const reveal = createBatcher<string>((paths) => {
    const perFolder = new Map(paths.map((path) => [dirname(path), path]));

    for (const path of perFolder.values()) {
      shell.showItemInFolder(path);
    }
  }, BATCH_DELAY_MS);

  return {
    notify: (title, message) => show({ title, message }),
    reveal,
  };
}
