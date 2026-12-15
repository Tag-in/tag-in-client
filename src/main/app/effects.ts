import { dirname } from 'node:path';
import { app, Notification, shell } from 'electron';
import {
  createBatcher,
  createNotificationHealth,
  summarizeNotices,
  type Notice,
} from '../engine/notification/index.ts';
import type { Effects } from '../engine/runner/index.ts';

const BATCH_DELAY_MS = 1500;
const APP_ID = 'io.github.tag-in.client';

export function createEffects(
  onNotificationProblem: (problem: string | undefined) => void,
): Effects {
  if (process.platform === 'win32') {
    app.setAppUserModelId(APP_ID);
  }

  const health = createNotificationHealth(onNotificationProblem);

  const show = createBatcher<Notice>((notices) => {
    const { title, message } = summarizeNotices(notices);
    const notification = new Notification({ title, body: message });

    notification.on('show', () => health.shown());
    notification.on('failed', (_event, reason) => health.failed(reason));
    notification.show();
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
