export interface TriggerWatcher {
  rescan(): Promise<void>;
  close(): Promise<void>;
}
