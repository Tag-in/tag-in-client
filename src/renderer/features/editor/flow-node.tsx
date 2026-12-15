import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { TriangleAlert } from 'lucide-react';
import { isRule } from '../../../shared/condition/index.ts';
import {
  NODE_TYPES,
  portLabel,
  portsOf,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';
import { cn } from '@/lib/utils';
import { NODE_DESCRIPTIONS, NODE_ICONS } from './node-style.ts';
import { describeRule } from './rule-summary.ts';

export type StepNode = Node<{ node: PipelineNode; name: string; hasProblem: boolean }, 'step'>;

function detail({ options }: PipelineNode): string {
  const { arguments: command, folder, template, cases, find, replace, message } = options;
  const rule = options.rule ?? options.only;

  if (typeof message === 'string') {
    return message;
  }

  if (typeof find === 'string') {
    return `${find} → ${replace ?? ''}`;
  }

  if (Array.isArray(cases)) {
    return `갈래 ${cases.length}개`;
  }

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
  const { trigger } = NODE_TYPES[node.type];
  const outputs = portsOf(node);
  const Icon = NODE_ICONS[node.type];
  const value = detail(node);
  const subtitle = value || NODE_DESCRIPTIONS[node.type];
  const isLiteral = value !== '' && !isRule(node.options.rule ?? node.options.only);

  return (
    <div
      className={cn(
        'w-48 animate-in rounded-xl bg-card text-card-foreground shadow-sm ring-1 ring-foreground/10 transition-shadow duration-150 fade-in-0 hover:shadow-md motion-reduce:animate-none motion-reduce:transition-none',
        hasProblem && 'ring-warning',
        selected && 'ring-2 ring-ring',
      )}
    >
      {!trigger && <Handle type="target" position={Position.Left} />}

      <div className="flex items-center gap-2 p-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Icon aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{name}</p>
          <p
            className={cn('truncate text-xs text-muted-foreground', isLiteral && 'font-mono')}
            title={subtitle}
          >
            {subtitle}
          </p>
        </div>
        {hasProblem && (
          <TriangleAlert aria-label="문제 있음" className="size-4 shrink-0 text-warning" />
        )}
      </div>

      {outputs.length > 0 && (
        <div className="border-t border-border py-1">
          {outputs.map((port) => (
            <div key={port} className="relative px-3 text-right text-xs text-muted-foreground">
              {portLabel(node, port)}
              <Handle type="source" id={port} position={Position.Right} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
