import { isShown, isText, NODE_TYPES, OPTION_CHECKS } from './node-types/index.ts';
import type { NodeType, PipelineNode } from './types.ts';
import { ensure, fields } from './validation.ts';

function checkOptions(node: PipelineNode, nodeType: NodeType, where: string): void {
  const allowedKeys = Object.keys(nodeType.options);
  const options = fields(node.options, allowedKeys, `${where} options`);

  for (const [key, field] of Object.entries(nodeType.options)) {
    const check = OPTION_CHECKS[field.input];

    if (field.optional || !isShown(node, field)) {
      ensure(
        !(key in options) || check(options[key], field),
        `${where}: options.${key} 값이 잘못됐습니다`,
      );
    } else {
      ensure(check(options[key], field), `${where}: options.${key} 값이 없거나 잘못됐습니다`);
    }
  }
}

function checkPosition(value: unknown, where: string): void {
  const position = fields(value, ['x', 'y'], `${where} position`);
  const isNumeric = Number.isFinite(position.x) && Number.isFinite(position.y);

  ensure(isNumeric, `${where}: position의 x, y는 숫자여야 합니다`);
}

function parseNode(value: unknown): PipelineNode {
  const node = fields(value, ['id', 'type', 'options', 'position'], '노드');
  const { id, type } = node;

  ensure(typeof id === 'string' && isText(id), '노드: id가 없습니다');

  const where = `노드 '${id}'`;
  const isKnownType = typeof type === 'string' && Object.hasOwn(NODE_TYPES, type);

  ensure(isKnownType, `${where}: 모르는 종류 '${type}'`);

  const nodeType = NODE_TYPES[type as string];

  checkOptions(node as unknown as PipelineNode, nodeType, where);

  const problem = nodeType.problem?.(node.options as Record<string, unknown>);

  ensure(problem === undefined, `${where}: ${problem}`);
  checkPosition(node.position, where);

  return node as unknown as PipelineNode;
}

export function collectNodes(values: unknown[]): Map<string, PipelineNode> {
  const parsedNodes = values.map(parseNode);
  const nodes = new Map<string, PipelineNode>();

  for (const node of parsedNodes) {
    ensure(!nodes.has(node.id), `노드 id '${node.id}'가 중복됩니다`);

    nodes.set(node.id, node);
  }

  return nodes;
}
