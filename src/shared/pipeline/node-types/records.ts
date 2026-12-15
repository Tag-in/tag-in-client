import type { NodeType } from '../types.ts';

export const RECORD_TYPES: Record<string, NodeType> = {
  notify: {
    label: '알림',
    outputs: ['out'],
    options: { message: { label: '문구', input: 'outputName' } },
  },
  appendRecord: {
    label: '목록에 기록',
    outputs: ['out'],
    options: {
      folder: { label: '기록할 폴더', input: 'folder' },
      name: { label: 'CSV 파일 이름', input: 'outputName' },
      columns: { label: '기록할 열', input: 'columns' },
    },
  },
  open: { label: '열기', outputs: ['out'], options: {} },
};
