import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { TriangleAlert } from 'lucide-react';
import { isRule } from '../../../shared/condition/index.ts';
import { NODE_TYPES, type PipelineNode } from '../../../shared/pipeline/index.ts';
import { cn } from '@/lib/utils';
import { NODE_ICONS, PORT_LABELS } from './node-style.ts';
import { describeRule } from './rule-summary.ts';

export type StepNode = Node<{ node: PipelineNode; name: string; hasProblem: boolean }, 'step'>;

function detail({ options }: PipelineNode): string {
  const { arguments: command, folder, template, rule } = options;

  if (isRule(rule)) {
    return describeRule(rule);
  }

  if (typeof command === 'string') {
    return command;
  }

  if (typeof folder === 'string') {
    return folder.split(/[\\/]/).findLast((part) => part !== '') ?? folder;
  }

  return typeof template === 'string' ? template : '';
}

export function FlowNode({ data, selected }: NodeProps<StepNode>) {
  const { node, name, hasProblem } = data;
  const { trigger, outputs } = NODE_TYPES[node.type];
  const Icon = NODE_ICONS[node.type];

  return (
    <div
      className={cn(
        'w-44 rounded-xl bg-card py-2 text-card-foreground shadow-xs ring-1 ring-foreground/10',
        hasProblem && 'ring-warning',
        selected && 'ring-2 ring-ring',
      )}
    >
      {!trigger && <Handle type="target" position={Position.Left} />}

      <p className="flex items-center gap-2 px-3">
        <Icon aria-hidden className="size-4" />
        <span className="truncate">{name}</span>
        {hasProblem && (
          <TriangleAlert aria-label="문제 있음" className="ml-auto size-4 shrink-0 text-warning" />
        )}
      </p>
      <p className="truncate px-3 font-mono text-xs text-muted-foreground" title={detail(node)}>
        {detail(node)}
      </p>

      {outputs.map((port) => (
        <div key={port} className="relative px-3 text-right text-xs text-muted-foreground">
          {PORT_LABELS[port]}
          <Handle type="source" id={port} position={Position.Right} />
        </div>
      ))}
    </div>
  );
}
