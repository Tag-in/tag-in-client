import { contextBridge, ipcRenderer } from 'electron';
import { APP_INFO_CHANNEL, type TagInApi } from '../shared/ipc/index.ts';

const api: TagInApi = {
  appInfo: () => ipcRenderer.invoke(APP_INFO_CHANNEL),
};

contextBridge.exposeInMainWorld('tagIn', api);
