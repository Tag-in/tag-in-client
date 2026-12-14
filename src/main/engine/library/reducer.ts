import type { LibraryAction, LibraryState } from './types.ts';

export function reduce(state: LibraryState, action: LibraryAction): LibraryState {
  if (action.type === 'pipelineAdded') {
    return { ...state, entries: [...state.entries, action.entry] };
  }

  if (action.type === 'pipelineUpdated') {
    const { pipeline } = action;
    const entries = state.entries.map((entry) => {
      return entry.pipeline.id === pipeline.id ? { ...entry, pipeline } : entry;
    });

    return { ...state, entries };
  }

  if (action.type === 'pipelineRemoved') {
    const entries = state.entries.filter((entry) => entry.pipeline.id !== action.id);

    return { ...state, entries };
  }

  if (action.type === 'programsSaved') {
    return { ...state, programs: action.programs, approvals: action.approvals };
  }

  if (action.type === 'preferencesSaved') {
    return { ...state, preferences: action.preferences };
  }

  return { ...state, settings: action.settings };
}
