import { COMMAND_VARIABLES } from '../command/index.ts';
import type { StaticType } from '../expression/index.ts';
import { groupNames } from '../extract/index.ts';
import { isVariable, placeholderNames, templateIssue } from '../template/index.ts';
import { loopBodies, loopTypesAt } from './loops.ts';
import { NODE_TYPES } from './node-types/index.ts';
import type { PipelineNode } from './types.ts';

const TEMPLATE_INPUTS = ['template', 'subfolder', 'outputName', 'arguments'];

function isBuiltIn(name: string, input: string): boolean {
  if (input === 'arguments') {
    return (COMMAND_VARIABLES as readonly string[]).includes(name);
  }

  return isVariable(name);
}

function unknownName(
  value: string,
  input: string,
  declared: Set<string>,
  variables: Record<string, StaticType>,
): string | undefined {
  if (input === 'arguments') {
    const names = placeholderNames(value);

    return names.find((name) => {
      return !isBuiltIn(name, input) && !declared.has(name) && !Object.hasOwn(variables, name);
    });
  }

  const issue = templateIssue(value, { allowCounter: true, declared, variables });

  if (issue?.kind !== 'variable') {
    return undefined;
  }

  return issue.message.replace('모르는 변수입니다: ', '');
}

export function declaredNames(nodes: readonly PipelineNode[]): Set<string> {
  const extractNodes = nodes.filter((node) => node.type === 'extract');

  return new Set(extractNodes.flatMap((node) => groupNames(String(node.options.pattern))));
}

export function undeclaredName(
  nodes: readonly PipelineNode[],
  variables: Record<string, StaticType> = {},
  bodies: ReturnType<typeof loopBodies> = new Map(),
): string | undefined {
  const declared = declaredNames(nodes);

  for (const node of nodes) {
    const scoped = { ...variables, ...loopTypesAt(bodies, node.id) };
    const fields = Object.entries(NODE_TYPES[node.type].options);

    for (const [key, { input }] of fields) {
      const value = node.options[key];

      if (!TEMPLATE_INPUTS.includes(input) || typeof value !== 'string') {
        continue;
      }

      const unknown = unknownName(value, input, declared, scoped);

      if (unknown !== undefined) {
        return `노드 '${node.id}': \${${unknown}}은 모르는 변수입니다. 변수 선언이나 값 추출 노드에서 만든 이름만 쓸 수 있습니다`;
      }
    }
  }

  return undefined;
}
