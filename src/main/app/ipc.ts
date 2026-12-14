import type { IpcMain, IpcMainInvokeEvent } from 'electron';
import type { ZodType } from 'zod';
import { isAppUrl } from './app-url.ts';

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const frame = event.senderFrame;
  const isMainFrame = frame !== null && frame === event.sender.mainFrame;

  if (!isMainFrame || !isAppUrl(frame.url)) {
    throw new Error('허용되지 않은 발신자의 요청입니다');
  }
}

export function handle<Args extends unknown[]>(
  ipcMain: Pick<IpcMain, 'handle'>,
  channel: string,
  schema: ZodType<Args>,
  listener: (...args: Args) => unknown,
): void {
  ipcMain.handle(channel, (event, ...received: unknown[]) => {
    assertTrustedSender(event);

    const args = schema.parse(received);

    return listener(...args);
  });
}
