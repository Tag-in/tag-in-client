import type { PipelineSummary, Snapshot } from '../../../shared/ipc/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { assertDirectory } from '../safe-fs/index.ts';
import type { Entry, LibraryState } from './types.ts';

async function isUsable(folder: string, allowedFolders: string[]): Promise<boolean> {
  try {
    await assertAllowed(folder, allowedFolders);
    await assertDirectory(folder);

    return true;
  } catch {
    return false;
  }
}

export async function summarize(entry: Entry, state: LibraryState): Promise<PipelineSummary> {
  const { id, name, nodes } = entry.pipeline;
  const { allowedFolders, enabledPipelines } = state.settings;
  const folders = nodes.flatMap((node) => {
    const { folder } = node.options;

    return typeof folder === 'string' ? [folder] : [];
  });
  const watch = nodes.find((node) => node.type === 'watch');
  const missingFolders: string[] = [];

  for (const folder of new Set(folders)) {
    const usable = await isUsable(folder, allowedFolders);

    if (!usable) {
      missingFolders.push(folder);
    }
  }

  return {
    id,
    name,
    watchFolder: String(watch?.options.folder ?? ''),
    enabled: enabledPipelines.includes(id),
    missingFolders,
  };
}

export async function buildSnapshot(
  state: LibraryState,
  version: number,
): Promise<Omit<Snapshot, 'queue'>> {
  const summaries = state.entries.map((entry) => summarize(entry, state));
  const pipelines = await Promise.all(summaries);

  pipelines.sort((first, second) => first.name.localeCompare(second.name, 'ko'));

  return {
    version,
    pipelines,
    brokenFiles: state.brokenFiles,
    allowedFolders: state.settings.allowedFolders,
    settingsError: state.settingsError,
  };
}
