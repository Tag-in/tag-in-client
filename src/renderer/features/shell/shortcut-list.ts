import { shortcutLabels } from '../editor/shortcuts.ts';

export interface ShortcutRow {
  action: string;
  keys: string;
}

export interface ShortcutGroup {
  title: string;
  rows: ShortcutRow[];
}

export function searchKeys(isMac: boolean): string {
  return isMac ? '⌘J' : 'Ctrl+J';
}

export function helpKeys(isMac: boolean): string {
  return isMac ? '⌘/' : 'Ctrl+/';
}

export function sidebarKeys(isMac: boolean): string {
  return isMac ? '⌘B' : 'Ctrl+B';
}

export function shortcutGroups(isMac: boolean): ShortcutGroup[] {
  const editor = shortcutLabels(isMac);

  return [
    {
      title: '앱',
      rows: [
        { action: '검색 열기', keys: searchKeys(isMac) },
        { action: '사이드바 접기·펴기', keys: sidebarKeys(isMac) },
        { action: '단축키 안내 열기', keys: helpKeys(isMac) },
      ],
    },
    {
      title: '파이프라인 편집기',
      rows: [
        { action: '저장', keys: editor.save },
        { action: '실행 취소', keys: editor.undo },
        { action: '다시 실행', keys: editor.redo },
        { action: '노드 복제', keys: editor.duplicate },
      ],
    },
  ];
}
