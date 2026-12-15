import { isShown, NODE_TYPES, OPTION_CHECKS } from '../node-types/index.ts';
import { reachedFrom } from '../graph.ts';
import type { OptionField, Pipeline, PipelineNode } from '../types.ts';
import type { Finding, PipelineCheck } from './types.ts';

function fieldProblem({ label, input }: OptionField, value: unknown): string {
  if (input === 'folder' || input === 'folders') {
    return `${label}를 골라 주세요`;
  }

  if (input === 'program') {
    return `${label}을 골라 주세요`;
  }

  const isEmpty = value === undefined || value === '';

  return isEmpty ? `${label}: 값을 입력해 주세요` : `${label}: 값이 잘못됐습니다`;
}

function optionProblems(node: PipelineNode, programIds: ReadonlySet<unknown>): string[] {
  const nodeType = NODE_TYPES[node.type];

  const problems = Object.entries(nodeType.options).flatMap(([key, field]) => {
    const value = node.options[key];

    if ((field.optional || !isShown(node, field)) && !(key in node.options)) {
      return [];
    }

    if (!OPTION_CHECKS[field.input](value, field)) {
      return [fieldProblem(field, value)];
    }

    if (field.input === 'program' && !programIds.has(value)) {
      return ['등록 해제된 프로그램입니다. 다시 골라 주세요'];
    }

    return [];
  });

  if (problems.length > 0) {
    return problems;
  }

  const problem = nodeType.problem?.(node.options);

  return problem === undefined ? [] : [problem];
}

export const optionsCheck: PipelineCheck = {
  id: 'options',
  level: 'block',
  run: (pipeline, { programIds }) => {
    return pipeline.nodes.flatMap((node) => {
      const messages = optionProblems(node, programIds);

      return messages.map((message) => ({ nodeId: node.id, message }));
    });
  },
};

export const reachCheck: PipelineCheck = {
  id: 'reach',
  level: 'block',
  run: (pipeline: Pipeline): Finding[] => {
    const trigger = pipeline.nodes.find((node) => NODE_TYPES[node.type].trigger);

    if (!trigger) {
      return [];
    }

    const reached = reachedFrom(trigger.id, pipeline.edges);
    const loose = pipeline.nodes.filter((node) => !reached.has(node.id));

    return loose.map((node) => ({ nodeId: node.id, message: '앞 단계와 연결되지 않았습니다' }));
  },
};
