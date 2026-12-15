import { join } from 'node:path';
import { app, Menu, nativeImage, Tray } from 'electron';
import type { Monitoring } from './monitoring.ts';

const ASSETS = join(import.meta.dirname, 'assets');

let tray: Tray | undefined;

function trayMenu(monitoring: Monitoring, showWindow: () => void): Menu {
  return Menu.buildFromTemplate([
    { label: '열기', click: showWindow },
    {
      label: '감시 일시정지',
      type: 'checkbox',
      checked: monitoring.isPaused(),
      enabled: monitoring.error === undefined,
      click: ({ checked }) => {
        monitoring.setPaused(checked).catch((error: unknown) => console.error(error));
      },
    },
    { type: 'separator' },
    { label: '종료', click: () => app.quit() },
  ]);
}

export function createTray(monitoring: Monitoring, showWindow: () => void): void {
  const isMac = process.platform === 'darwin';
  const iconName = isMac ? 'trayTemplate.png' : 'tray.png';
  const icon = nativeImage.createFromPath(join(ASSETS, iconName));
  tray = new Tray(icon);
  tray.setToolTip('Tag-in');
  tray.setContextMenu(trayMenu(monitoring, showWindow));
  monitoring.onPauseChange(() => {
    tray?.setContextMenu(trayMenu(monitoring, showWindow));
  });

  if (!isMac) {
    tray.on('click', showWindow);
  }
}
