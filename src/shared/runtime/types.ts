export interface RuntimeSettings {
  stableMs: number;
  extraTemporaryExtensions: string[];
  extraIgnoredNames: string[];
  runLimit: number;
  heavyLimit: number;
  lockRetries: number;
  zipEntryLimit: number;
  zipSizeLimitGb: number;
  previewLimit: number;
  gateFailBlock: number;
  gateFailWarn: number;
  gateTrashBlock: number;
  gateTrashWarn: number;
  gateUnchangedWarn: number;
  gateCollisionWarn: number;
  gateSeconds: number;
}

export type RuntimeNumberKey = {
  [Key in keyof RuntimeSettings]: RuntimeSettings[Key] extends number ? Key : never;
}[keyof RuntimeSettings];

export type RuntimeListKey = Exclude<keyof RuntimeSettings, RuntimeNumberKey>;
