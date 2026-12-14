import { CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import type { Status } from './history/status.ts';

export type PipelineState = 'needsSetup' | 'on' | 'off';

export const PIPELINE_STATES: Record<PipelineState, Status> = {
  needsSetup: { label: '설정 필요', Icon: TriangleAlert, color: 'text-warning' },
  on: { label: '켜짐', Icon: CircleCheck, color: 'text-success' },
  off: { label: '꺼짐', Icon: CircleDashed, color: 'text-muted-foreground' },
};

export function pipelineState({ enabled, missingFolders }: PipelineSummary): PipelineState {
  if (missingFolders.length > 0) {
    return 'needsSetup';
  }

  return enabled ? 'on' : 'off';
}
