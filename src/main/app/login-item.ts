import { app } from 'electron';
import type { LoginItem } from '../../shared/ipc/index.ts';

export function readLoginItem(): LoginItem {
  if (!app.isPackaged) {
    return { available: false, enabled: false };
  }

  const settings = app.getLoginItemSettings();

  return { available: true, enabled: settings.openAtLogin };
}

export function setLoginItem(enabled: boolean): LoginItem {
  if (!app.isPackaged) {
    throw new Error('설치한 앱에서만 로그인할 때 시작을 바꿀 수 있습니다');
  }

  app.setLoginItemSettings({ openAtLogin: enabled });

  return readLoginItem();
}
