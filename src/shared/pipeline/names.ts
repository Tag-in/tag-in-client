import { COMMAND_VARIABLES } from '../command/index.ts';
import { groupNames } from '../extract/index.ts';
import { isVariable, placeholderNames } from '../template/index.ts';
import { NODE_TYPES } from './node-types/index.ts';
import type { PipelineNode } from './types.ts';

const TEMPLATE_INPUTS = ['template', 'subfolder', 'outputName', 'arguments'];

function isBuiltIn(name: string, input: string): boolean {
  if (input === 'arguments') {
    return (COMMAND_VARIABLES as readonly string[]).includes(name);
  }

  return isVariable(name);
}

export function declaredNames(nodes: readonly PipelineNode[]): Set<string> {
  const extractNodes = nodes.filter((node) => node.type === 'extract');

  return new Set(extractNodes.flatMap((node) => groupNames(String(node.options.pattern))));
}

export function undeclaredName(nodes: readonly PipelineNode[]): string | undefined {
  const declared = declaredNames(nodes);

  for (const node of nodes) {
    const fields = Object.entries(NODE_TYPES[node.type].options);

    for (const [key, { input }] of fields) {
      const value = node.options[key];

      if (!TEMPLATE_INPUTS.includes(input) || typeof value !== 'string') {
        continue;
      }

      const names = placeholderNames(value);
      const unknown = names.find((name) => !isBuiltIn(name, input) && !declared.has(name));

      if (unknown !== undefined) {
        return `노드 '${node.id}': \${${unknown}}은 모르는 변수입니다. 값 추출 노드에서 만든 이름만 쓸 수 있습니다`;
      }
    }
  }

  return undefined;
}
