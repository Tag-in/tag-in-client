import type { ProblemAction, Problems } from './types.ts';

export function reduce(state: Problems, action: ProblemAction): Problems {
  if (action.type === 'reported') {
    if (state[action.id] === action.message) {
      return state;
    }

    return { ...state, [action.id]: action.message };
  }

  if (!(action.id in state)) {
    return state;
  }

  const remaining = { ...state };

  delete remaining[action.id];

  return remaining;
}
