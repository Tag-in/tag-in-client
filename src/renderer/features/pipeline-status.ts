import {
  CircleCheck,
  CircleDashed,
  MousePointerClick,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import type { Status } from './history/status.ts';

export type PipelineState = 'needsSetup' | 'needsApproval' | 'on' | 'off' | 'manual';

export const PIPELINE_STATES: Record<PipelineState, Status> = {
  needsSetup: { label: '설정 필요', Icon: TriangleAlert, color: 'text-warning' },
  needsApproval: { label: '승인 필요', Icon: ShieldAlert, color: 'text-warning' },
  on: { label: '켜짐', Icon: CircleCheck, color: 'text-success' },
  off: { label: '꺼짐', Icon: CircleDashed, color: 'text-muted-foreground' },
  manual: { label: '직접 실행', Icon: MousePointerClick, color: 'text-muted-foreground' },
};

export function isManual({ watchFolder }: PipelineSummary): boolean {
  return watchFolder === '';
}

export function needsSetup({ missingFolders, commandState }: PipelineSummary): boolean {
  return missingFolders.length > 0 || commandState === 'program';
}

export function isBlocked(pipeline: PipelineSummary): boolean {
  return needsSetup(pipeline) || pipeline.commandState === 'approval';
}

export function pipelineState(pipeline: PipelineSummary): PipelineState {
  const { enabled, commandState } = pipeline;

  if (needsSetup(pipeline)) {
    return 'needsSetup';
  }

  if (commandState === 'approval') {
    return 'needsApproval';
  }

  if (isManual(pipeline)) {
    return 'manual';
  }

  return enabled ? 'on' : 'off';
}
