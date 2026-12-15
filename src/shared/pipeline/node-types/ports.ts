import type { Pipeline, PipelineNode, OptionField, SwitchCase, WatchScope } from '../types.ts';
import { ELSE_PORT } from './branches.ts';
import { isLoopControl } from './loops.ts';
import { NODE_TYPES } from './registry.ts';

export function outputsOf({ type, options }: PipelineNode): readonly string[] {
  const { outputs, outputsFrom } = NODE_TYPES[type];

  return outputsFrom?.(options) ?? outputs;
}

export const ERROR_PORT = 'error';

export function portsOf(node: PipelineNode): readonly string[] {
  const outputs = outputsOf(node);

  if (NODE_TYPES[node.type].trigger || node.type === 'stop' || isLoopControl(node)) {
    return outputs;
  }

  return [...outputs, ERROR_PORT];
}

const PORT_LABELS: Record<string, string> = {
  [ERROR_PORT]: '실패',
  out: '다음',
  body: '반복 본문',
  done: '반복 완료',
  true: '참',
  false: '거짓',
  [ELSE_PORT]: '그 외',
  duplicate: '중복',
  new: '새 파일',
  found: '찾음',
  missing: '못 찾음',
};

export function portLabel({ options }: PipelineNode, port: string): string {
  const cases = (options.cases ?? []) as SwitchCase[];
  const found = cases.find((candidate) => candidate.id === port);

  return found?.name ?? PORT_LABELS[port];
}

export function keepsSource({ type, options }: PipelineNode): boolean {
  return type === 'copy' && options.keepSource === true;
}

export function folderValues(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.filter((folder): folder is string => typeof folder === 'string');
  }

  return [];
}

export function nodeFolders(node: PipelineNode): string[] {
  const fields = Object.entries(NODE_TYPES[node.type].options);
  const folderFields = fields.filter(([, field]) => {
    return (field.input === 'folder' || field.input === 'folders') && isShown(node, field);
  });

  return folderFields.flatMap(([key]) => folderValues(node.options[key]));
}

export function folderOptions(pipeline: Pipeline): string[] {
  return pipeline.nodes.flatMap(nodeFolders);
}

export function isShown(node: PipelineNode, field: OptionField): boolean {
  if (field.shownWhen === undefined) {
    return true;
  }

  const current = node.options[field.shownWhen.key];

  return typeof current === 'string' && field.shownWhen.values.includes(current);
}

export function folderTrigger(pipeline: Pipeline): PipelineNode | undefined {
  return pipeline.nodes.find((node) => node.type === 'watch' || node.type === 'schedule');
}

export function watchScope(pipeline: Pipeline): WatchScope {
  const trigger = folderTrigger(pipeline);

  return {
    folder: (trigger?.options.folder as string | undefined) ?? '',
    patterns: trigger?.options.patterns as string[] | undefined,
    caseSensitive: trigger?.options.caseSensitive as boolean | undefined,
    stableMs: trigger?.options.stableMs as number | undefined,
    event: trigger?.options.event as WatchScope['event'],
    depth: (trigger?.options.depth as number | undefined) ?? 0,
    destinations: folderOptions({
      ...pipeline,
      nodes: pipeline.nodes.filter((node) => node.type !== 'forEach'),
    }),
  };
}
