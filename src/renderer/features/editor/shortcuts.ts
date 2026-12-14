export type Command = 'save' | 'undo' | 'redo';

export interface KeyPress {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function shortcutLabels(isMac: boolean): Record<Command, string> {
  if (isMac) {
    return { save: '⌘S', undo: '⌘Z', redo: '⇧⌘Z' };
  }

  return { save: 'Ctrl+S', undo: 'Ctrl+Z', redo: 'Ctrl+Y' };
}

export function commandOf(press: KeyPress, isMac: boolean): Command | undefined {
  const hasModifier = isMac ? press.metaKey : press.ctrlKey;

  if (!hasModifier || press.altKey) {
    return undefined;
  }

  const isLatin = /^[a-z]$/i.test(press.key);
  const letter = isLatin ? press.key : press.code.replace('Key', '');
  const key = letter.toLowerCase();

  if (key === 'z') {
    return press.shiftKey ? 'redo' : 'undo';
  }

  if (key === 'y' && !isMac) {
    return 'redo';
  }

  if (key === 's' && !press.shiftKey) {
    return 'save';
  }

  return undefined;
}
