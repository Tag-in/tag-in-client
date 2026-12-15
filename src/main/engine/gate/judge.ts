import type { GateFinding } from '../../../shared/ipc/index.ts';
import type { RuntimeSettings } from '../../../shared/runtime/index.ts';
import type { GateMetrics } from './measure.ts';

export interface GateRun {
  metrics: GateMetrics;
  timedOut: boolean;
}

function percent(count: number, total: number): number {
  return total === 0 ? 0 : (count / total) * 100;
}

function worstNode(metrics: GateMetrics): string | undefined {
  let worst: string | undefined;
  let worstCount = 0;

  for (const [nodeId, count] of metrics.failuresByNode) {
    if (count > worstCount) {
      worst = nodeId;
      worstCount = count;
    }
  }

  return worst;
}

function describe(label: string, count: number, total: number): string {
  const rate = Math.round(percent(count, total));

  return `시험한 파일 ${total}개 중 ${count}개(${rate}%)가 ${label}`;
}

function grade(
  findings: GateFinding[],
  label: string,
  count: number,
  total: number,
  warnAt: number,
  blockAt: number | undefined,
  nodeId?: string,
): void {
  const rate = percent(count, total);
  const message = describe(label, count, total);

  if (blockAt !== undefined && rate >= blockAt) {
    findings.push({
      level: 'block',
      nodeId,
      message: `${message}. 차단 기준은 ${blockAt}%입니다.`,
    });

    return;
  }

  if (rate >= warnAt) {
    findings.push({ level: 'warn', nodeId, message: `${message}. 주의 기준은 ${warnAt}%입니다.` });
  }
}

export function judge(run: GateRun, limits: RuntimeSettings): GateFinding[] {
  const { metrics, timedOut } = run;
  const { tested } = metrics;
  const findings: GateFinding[] = [];

  if (timedOut) {
    findings.push({
      level: 'block',
      message: `시험이 ${limits.gateSeconds}초 안에 끝나지 않았습니다. 끝나지 않는 반복이나 너무 느린 단계가 있을 수 있습니다.`,
    });
  }

  if (metrics.limited > 0) {
    findings.push({
      level: 'block',
      message: `시험한 파일 ${tested}개 중 ${metrics.limited}개가 식 또는 실행 안전선에 닿았습니다. 파일당 가장 많이 돈 반복은 ${metrics.maxIterationsObserved}회입니다.`,
    });
  }

  if (tested === 0) {
    findings.push({
      level: 'warn',
      message: '시험할 파일이 없어 실제 파일로는 확인하지 못했습니다.',
    });

    return findings;
  }

  grade(
    findings,
    '실패했습니다',
    metrics.failed,
    tested,
    limits.gateFailWarn,
    limits.gateFailBlock,
    worstNode(metrics),
  );
  grade(
    findings,
    '휴지통으로 갑니다',
    metrics.trashed,
    tested,
    limits.gateTrashWarn,
    limits.gateTrashBlock,
  );
  grade(
    findings,
    '아무 변화 없이 끝납니다',
    metrics.unchanged,
    tested,
    limits.gateUnchangedWarn,
    undefined,
  );
  grade(
    findings,
    '이름이 겹쳐 번호가 붙습니다',
    metrics.collided,
    tested,
    limits.gateCollisionWarn,
    undefined,
  );

  return findings;
}
