import { isText } from './node-types/index.ts';
import type { PipelineEdge } from './types.ts';
import { ensure, fields } from './validation.ts';

export function parseEdge(value: unknown): PipelineEdge {
  const edge = fields(value, ['from', 'fromPort', 'to'], '선');
  const isComplete = isText(edge.from) && isText(edge.fromPort) && isText(edge.to);

  ensure(isComplete, '선: from, fromPort, to가 필요합니다');

  return edge as unknown as PipelineEdge;
}
