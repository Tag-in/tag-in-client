import {
  CircleCheck,
  FunctionSquare,
  CircleDashed,
  MousePointerClick,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import type { PipelineSummary } from '../../shared/ipc/index.ts';
import { NODE_TYPES } from '../../shared/pipeline/index.ts';
import type { Status } from './history/status.ts';

export type PipelineState = 'needsSetup' | 'needsApproval' | 'on' | 'off' | 'manual' | 'function';

export const PIPELINE_STATES: Record<PipelineState, Status> = {
  needsSetup: { label: '설정 필요', Icon: TriangleAlert, color: 'text-warning' },
  needsApproval: { label: '승인 필요', Icon: ShieldAlert, color: 'text-warning' },
  on: { label: '켜짐', Icon: CircleCheck, color: 'text-success' },
  off: { label: '꺼짐', Icon: CircleDashed, color: 'text-muted-foreground' },
  function: { label: '함수', Icon: FunctionSquare, color: 'text-muted-foreground' },
  manual: { label: '직접 실행', Icon: MousePointerClick, color: 'text-muted-foreground' },
};

export type PipelineGroup = 'auto' | 'manual' | 'function';

export function isFunction({ parameters }: PipelineSummary): boolean {
  return parameters !== undefined;
}

export function isManual({ watchFolder }: PipelineSummary): boolean {
  return watchFolder === '';
}

export function pipelineGroup(pipeline: PipelineSummary): PipelineGroup {
  if (isFunction(pipeline)) {
    return 'function';
  }

  if (isManual(pipeline)) {
    return 'manual';
  }

  return 'auto';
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

  if (isFunction(pipeline)) {
    return 'function';
  }

  if (isManual(pipeline)) {
    return 'manual';
  }

  return enabled ? 'on' : 'off';
}

const NON_ACTION_TYPES = new Set(['condition', 'switch', 'duplicate', 'extract']);

export function hasAction({ nodeTypes }: PipelineSummary): boolean {
  return nodeTypes.some((type) => {
    const isTrigger = NODE_TYPES[type]?.trigger === true;

    return !isTrigger && !NON_ACTION_TYPES.has(type);
  });
}

function folderKey(folder: string): string {
  return folder.replace(/[\\/]+$/, '');
}

export function sharedWatchers(
  pipeline: PipelineSummary,
  all: readonly PipelineSummary[],
): string[] {
  if (isManual(pipeline)) {
    return [];
  }

  const key = folderKey(pipeline.watchFolder);
  const sharing = all.filter((other) => {
    return other.id !== pipeline.id && other.enabled && folderKey(other.watchFolder) === key;
  });

  return sharing.map((other) => other.name);
}

export function setupProblems(pipeline: PipelineSummary): string[] {
  const { missingFolders, deniedFolders, unallowedFolders } = pipeline;
  const problems: string[] = [];

  if (deniedFolders.length > 0) {
    problems.push('폴더를 읽을 권한이 없습니다. 설정에서 해결 방법을 확인해 주세요.');
  }

  if (unallowedFolders.length > 0) {
    problems.push('허용 폴더가 아닌 폴더를 쓰고 있습니다.');
  }

  if (missingFolders.length > deniedFolders.length + unallowedFolders.length) {
    problems.push('폴더가 없습니다. 편집에서 폴더를 다시 골라 주세요.');
  }

  return problems;
}
