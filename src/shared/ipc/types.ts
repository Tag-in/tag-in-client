export interface AppInfo {
  platform: string;
  electronVersion: string;
  nodeVersion: string;
  sqliteVersion: string;
}

export interface TagInApi {
  appInfo(): Promise<AppInfo>;
}
