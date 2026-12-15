import { functionProblems } from './check/functions.ts';
import { parseEdge } from './edge.ts';
import { loopProblems } from './check/loops.ts';
import { loopBodies, loopTypesAt } from './loops.ts';
import { variableCheck } from './check/variables.ts';
import { waitProblem } from './check/wait.ts';
import { checkGraph } from './graph.ts';
import { collectNodes } from './node.ts';
import { declaredNames, undeclaredName } from './names.ts';
import { isText } from './node-types/index.ts';
import { settingsProblem } from './settings.ts';
import type { Pipeline } from './types.ts';
import { ensure, fields } from './validation.ts';
import { scopeTypesOf, variableTypesOf, variablesProblem } from './variables.ts';

export function parsePipeline(value: unknown): Pipeline {
  const version = (value as { schemaVersion?: unknown } | null)?.schemaVersion;

  ensure(version === 1, `지원하지 않는 schemaVersion: ${version}`);

  const pipeline = fields(
    value,
    ['schemaVersion', 'id', 'name', 'nodes', 'edges', 'settings', 'variables'],
    '파이프라인',
  );

  ensure(isText(pipeline.id), '파이프라인: id가 없습니다');
  ensure(isText(pipeline.name), '파이프라인 이름을 입력해 주세요');

  const hasLists = Array.isArray(pipeline.nodes) && Array.isArray(pipeline.edges);

  ensure(hasLists, 'nodes와 edges는 배열이어야 합니다');

  if (pipeline.settings !== undefined) {
    const problem = settingsProblem(pipeline.settings);

    ensure(problem === undefined, `${problem}`);
  }

  const variableProblem = variablesProblem(pipeline.variables);

  ensure(variableProblem === undefined, `${variableProblem}`);

  const nodes = collectNodes(pipeline.nodes as unknown[]);
  const edges = (pipeline.edges as unknown[]).map(parseEdge);

  checkGraph(nodes, edges);

  const variableTypes = variableTypesOf(pipeline.variables as Pipeline['variables']);
  const parsed = pipeline as unknown as Pipeline;
  const scopeTypes = scopeTypesOf(parsed);
  const bodies = loopBodies(parsed);
  const extracted = declaredNames([...nodes.values()]);
  const clash = [...extracted].find((name) => Object.hasOwn(variableTypes, name));

  ensure(clash === undefined, `변수 '${clash}'가 값 추출 노드가 만든 이름과 겹칩니다`);

  const functionProblem = functionProblems(parsed)[0];

  ensure(
    functionProblem === undefined,
    `노드 '${functionProblem?.nodeId}': ${functionProblem?.message}`,
  );

  const loopProblem = loopProblems(parsed)[0];

  ensure(loopProblem === undefined, `노드 '${loopProblem?.nodeId}': ${loopProblem?.message}`);

  const undeclared = undeclaredName([...nodes.values()], scopeTypes, bodies);

  ensure(undeclared === undefined, `${undeclared}`);

  for (const node of nodes.values()) {
    if (node.type === 'wait') {
      const variables = { ...scopeTypes, ...loopTypesAt(bodies, node.id) };
      const scope = { allowCounter: false, declared: extracted, variables };
      const problem = waitProblem(node.options.seconds as string, scope);

      ensure(problem === undefined, `노드 '${node.id}': ${problem}`);
    }
  }

  if (bodies.size > 0) {
    const problem = variableCheck.run(parsed, { programIds: new Set() })[0];

    ensure(problem === undefined, `노드 '${problem?.nodeId}': ${problem?.message}`);
  }

  return parsed;
}
