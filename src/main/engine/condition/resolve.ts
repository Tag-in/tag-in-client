import { NODE_TYPES, type PipelineNode } from '../../../shared/pipeline/index.ts';
import { scopeVariables } from '../variables/index.ts';
import { isVariable } from '../../../shared/template/index.ts';

const PLACEHOLDER = /\$\$\{|\$\{([\p{L}\p{N}_]+)\}/gu;

const RESOLVED_INPUTS = ['template', 'subfolder', 'outputName'];

function fill(text: string, extracted: Readonly<Record<string, string>>): string {
  return text.replace(PLACEHOLDER, (placeholder, name?: string) => {
    if (name === undefined || isVariable(name)) {
      return placeholder;
    }

    const value = extracted[name];

    if (value === undefined && Object.hasOwn(scopeVariables(), name)) {
      return placeholder;
    }

    if (value === undefined) {
      throw new Error(`값이 없습니다: \${${name}}`);
    }

    return value;
  });
}

export function resolveNode(
  node: PipelineNode,
  extracted: Readonly<Record<string, string>>,
): PipelineNode {
  const fields = Object.entries(NODE_TYPES[node.type].options);
  const options: Record<string, unknown> = { ...node.options };

  for (const [key, { input }] of fields) {
    const value = options[key];

    if (RESOLVED_INPUTS.includes(input) && typeof value === 'string') {
      options[key] = fill(value, extracted);
    }
  }

  if (node.type === 'command') {
    options.extracted = extracted;
  }

  return { ...node, options };
}
