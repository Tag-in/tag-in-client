import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  APP_INFO_CHANNEL,
  FOLDER_ADD_CHANNEL,
  FOLDER_REMOVE_CHANNEL,
  PROGRAM_ADD_CHANNEL,
  PROGRAM_REMOVE_CHANNEL,
  PIPELINE_CREATE_CHANNEL,
  PIPELINE_DUPLICATE_CHANNEL,
  NODE_FOLDER_CHOOSE_CHANNEL,
  PIPELINE_ENABLE_CHANNEL,
  PIPELINE_APPROVE_CHANNEL,
  PIPELINE_PREVIEW_CHANNEL,
  PIPELINE_READ_CHANNEL,
  PIPELINE_SAVE_CHANNEL,
  PIPELINE_REMOVE_CHANNEL,
  SNAPSHOT_CHANGED_CHANNEL,
  SNAPSHOT_CHANNEL,
  QUEUE_CANCEL_CHANNEL,
  QUEUE_CANCEL_WAITING_CHANNEL,
  RUN_CANCEL_CHANNEL,
  RUN_CHOOSE_CHANNEL,
  RUN_FILES_CHANNEL,
  RUN_LIST_CHANNEL,
  RUN_RETRY_CHANNEL,
  RUN_STATS_CHANNEL,
  MONITOR_PAUSE_CHANNEL,
  RUN_STEPS_CHANNEL,
  RUN_UNDO_CHANNEL,
  RUN_REVEAL_CHANNEL,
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
  readPipeline: (id) => ipcRenderer.invoke(PIPELINE_READ_CHANNEL, id),
  savePipeline: (pipeline) => ipcRenderer.invoke(PIPELINE_SAVE_CHANNEL, pipeline),
  previewPipeline: (pipeline) => ipcRenderer.invoke(PIPELINE_PREVIEW_CHANNEL, pipeline),
  chooseNodeFolder: () => ipcRenderer.invoke(NODE_FOLDER_CHOOSE_CHANNEL),
  removePipeline: (id) => ipcRenderer.invoke(PIPELINE_REMOVE_CHANNEL, id),
  setPipelineEnabled: (id, enabled) => ipcRenderer.invoke(PIPELINE_ENABLE_CHANNEL, id, enabled),
  approvePipeline: (id) => ipcRenderer.invoke(PIPELINE_APPROVE_CHANNEL, id),
  addFolder: () => ipcRenderer.invoke(FOLDER_ADD_CHANNEL),
  removeFolder: (folder) => ipcRenderer.invoke(FOLDER_REMOVE_CHANNEL, folder),
  addProgram: () => ipcRenderer.invoke(PROGRAM_ADD_CHANNEL),
  removeProgram: (id) => ipcRenderer.invoke(PROGRAM_REMOVE_CHANNEL, id),
  listRuns: (limit, filter) => ipcRenderer.invoke(RUN_LIST_CHANNEL, limit, filter),
  runSteps: (runId) => ipcRenderer.invoke(RUN_STEPS_CHANNEL, runId),
  runStats: (days) => ipcRenderer.invoke(RUN_STATS_CHANNEL, days),
  setPaused: (paused) => ipcRenderer.invoke(MONITOR_PAUSE_CHANNEL, paused),
  runFiles: (pipelineId, files) => {
    const paths = files.map((file) => webUtils.getPathForFile(file));

    return ipcRenderer.invoke(RUN_FILES_CHANNEL, pipelineId, paths);
  },
  chooseAndRun: (pipelineId, kind) => ipcRenderer.invoke(RUN_CHOOSE_CHANNEL, pipelineId, kind),
  cancelRun: (runId) => ipcRenderer.invoke(RUN_CANCEL_CHANNEL, runId),
  cancelQueued: (jobId) => ipcRenderer.invoke(QUEUE_CANCEL_CHANNEL, jobId),
  cancelWaiting: (jobIds) => ipcRenderer.invoke(QUEUE_CANCEL_WAITING_CHANNEL, jobIds),
  retryRun: (runId) => ipcRenderer.invoke(RUN_RETRY_CHANNEL, runId),
  undoRuns: (runIds) => ipcRenderer.invoke(RUN_UNDO_CHANNEL, runIds),
  revealRun: (runId) => ipcRenderer.invoke(RUN_REVEAL_CHANNEL, runId),
};

contextBridge.exposeInMainWorld('tagIn', api);
