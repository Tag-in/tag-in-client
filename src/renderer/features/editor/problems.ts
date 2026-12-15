import {
  NODE_TYPES,
  OPTION_CHECKS,
  parsePipeline,
  reachedFrom,
  type OptionField,
  type Pipeline,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';

export interface Problem {
  nodeId?: string;
  message: string;
}

function fieldProblem({ label, input }: OptionField, value: unknown): string {
  if (input === 'folder') {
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

    if (field.optional && !(key in node.options)) {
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

function parseProblem(pipeline: Pipeline): Problem[] {
  try {
    parsePipeline(pipeline);

    return [];
  } catch (error) {
    return [{ message: (error as Error).message }];
  }
}

export function problemsOf(pipeline: Pipeline, programs: readonly { id: string }[]): Problem[] {
  if (pipeline.name.trim() === '') {
    return [{ message: '파이프라인 이름을 입력해 주세요' }];
  }

  const programIds = new Set<unknown>(programs.map((program) => program.id));
  const trigger = pipeline.nodes.find((node) => NODE_TYPES[node.type].trigger);
  const reached = trigger && reachedFrom(trigger.id, pipeline.edges);

  const problems = pipeline.nodes.flatMap((node) => {
    const messages = optionProblems(node, programIds);

    if (reached && !reached.has(node.id)) {
      messages.push('앞 단계와 연결되지 않았습니다');
    }

    return messages.map((message) => ({ nodeId: node.id, message }));
  });

  return problems.length > 0 ? problems : parseProblem(pipeline);
}
