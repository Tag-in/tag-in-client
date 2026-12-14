import {
  History as HistoryIcon,
  LayoutDashboard,
  Settings as SettingsIcon,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { StartView } from '../../../shared/ipc/index.ts';

export type View = StartView;

interface Group {
  label: string;
  views: { id: View; label: string; Icon: LucideIcon }[];
}

export const GROUPS: Group[] = [
  { label: '개요', views: [{ id: 'dashboard', label: '대시보드', Icon: LayoutDashboard }] },
  {
    label: '작업',
    views: [
      { id: 'pipelines', label: '파이프라인', Icon: Workflow },
      { id: 'history', label: '실행 기록', Icon: HistoryIcon },
    ],
  },
  { label: '관리', views: [{ id: 'settings', label: '설정', Icon: SettingsIcon }] },
];

export const VIEWS = GROUPS.flatMap((group) => group.views);
