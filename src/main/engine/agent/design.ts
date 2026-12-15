import { z } from 'zod';
import type { Pipeline } from '../../../shared/pipeline/index.ts';
import { parsePipeline } from '../pipeline/index.ts';

const NODE = z.object({
  id: z.string().min(1),
  type: z.string().min(1).describe('노드 종류의 type'),
  options: z.record(z.string(), z.unknown()),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

const EDGE = z.object({
  from: z.string().min(1),
  fromPort: z.string().min(1),
  to: z.string().min(1),
});

export const DESIGN = z.object({
  name: z.string().trim().min(1).max(100),
  nodes: z.array(NODE).min(1).max(100),
  edges: z.array(EDGE).max(200),
  variables: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('파이프라인 변수 선언. 고칠 때는 읽은 값을 그대로 보냅니다'),
  settings: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('반복·재귀·시간 상한. 고칠 때는 읽은 값을 그대로 보냅니다'),
});

export type Design = z.infer<typeof DESIGN>;

const NODE_SPACING = 260;

export function toPipeline(design: Design, id: string): Pipeline {
  const { name, edges, variables, settings } = design;
  const nodes = design.nodes.map((node, index) => ({
    ...node,
    position: node.position ?? { x: index * NODE_SPACING, y: 0 },
  }));

  return parsePipeline({
    schemaVersion: 1,
    id,
    name,
    nodes,
    edges,
    ...(variables !== undefined && { variables }),
    ...(settings !== undefined && { settings }),
  });
}
