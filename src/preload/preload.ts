import { contextBridge, ipcRenderer } from 'electron';
import {
  APP_INFO_CHANNEL,
  FOLDER_ADD_CHANNEL,
  FOLDER_REMOVE_CHANNEL,
  PIPELINE_CREATE_CHANNEL,
  PIPELINE_DUPLICATE_CHANNEL,
  PIPELINE_ENABLE_CHANNEL,
  PIPELINE_REMOVE_CHANNEL,
  SNAPSHOT_CHANGED_CHANNEL,
  SNAPSHOT_CHANNEL,
  type TagInApi,
} from '../shared/ipc/index.ts';

const api: TagInApi = {
  appInfo: () => ipcRenderer.invoke(APP_INFO_CHANNEL),
  snapshot: () => ipcRenderer.invoke(SNAPSHOT_CHANNEL),
  onSnapshot: (listener) => {
    ipcRenderer.on(SNAPSHOT_CHANGED_CHANNEL, (_, snapshot) => listener(snapshot));
  },
  createPipeline: (name) => ipcRenderer.invoke(PIPELINE_CREATE_CHANNEL, name),
  duplicatePipeline: (id) => ipcRenderer.invoke(PIPELINE_DUPLICATE_CHANNEL, id),
  removePipeline: (id) => ipcRenderer.invoke(PIPELINE_REMOVE_CHANNEL, id),
  setPipelineEnabled: (id, enabled) => ipcRenderer.invoke(PIPELINE_ENABLE_CHANNEL, id, enabled),
  addFolder: () => ipcRenderer.invoke(FOLDER_ADD_CHANNEL),
  removeFolder: (folder) => ipcRenderer.invoke(FOLDER_REMOVE_CHANNEL, folder),
};

contextBridge.exposeInMainWorld('tagIn', api);
