import { useState, type Dispatch, type SetStateAction } from 'react';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import type { Edge, EdgeChangeset, NodeChangeset, ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { leave } from '@/lib/motion';
import { NODE_TYPES, portLabel, type Pipeline } from '../../../shared/pipeline/index.ts';
import { connect, disconnect, moveNode, reconnectProblem, removeNode } from './draft.ts';
import { FlowNode, type StepNode } from './flow-node.tsx';
import { useGlide } from './use-glide.ts';
import { nodeNames } from './names.ts';
import type { Problem } from './problems.ts';

const FLOW_NODE_TYPES = { step: FlowNode };

const DELETE_KEYS = ['Backspace', 'Delete'];

const ARIA_LABELS = {
  'node.a11yDescription.default':
    'Enter나 스페이스로 선택하고, 화살표 키로 옮기고, Delete로 삭제합니다.',
  'node.a11yDescription.keyboardDisabled': 'Enter나 스페이스로 선택합니다.',
  'edge.a11yDescription.default': 'Enter나 스페이스로 선택하고, Delete로 삭제합니다.',
};

type Size = { width: number; height: number };

interface Props {
  pipeline: Pipeline;
  selected?: string;
  problems: readonly Problem[];
  motionKey: number;
  onSelect: Dispatch<SetStateAction<string | undefined>>;
  onChange: (update: (current: Pipeline) => Pipeline, group?: unknown) => void;
  onGroupEnd: () => void;
  onRefuse: (reason: string) => void;
  onOpen: () => void;
  onReady: (instance: ReactFlowInstance<StepNode>) => void;
}

export function Canvas(props: Props) {
  const {
    pipeline,
    selected,
    problems,
    motionKey,
    onSelect,
    onChange,
    onGroupEnd,
    onRefuse,
    onOpen,
    onReady,
  } = props;
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [selectedEdge, setSelectedEdge] = useState<string>();
  const positionOf = useGlide(pipeline.nodes, motionKey);

  const names = nodeNames(pipeline);
  const troubled = new Set(problems.map((problem) => problem.nodeId));

  const nodes: StepNode[] = pipeline.nodes.map((node) => {
    const name = names.get(node.id)!;
    const hasProblem = troubled.has(node.id);

    return {
      id: node.id,
      type: 'step',
      position: positionOf(node),
      data: { node, name, hasProblem },
      measured: sizes[node.id],
      selected: node.id === selected,
      deletable: !NODE_TYPES[node.type].trigger,
      ariaLabel: hasProblem ? `${name}, 문제 있음` : name,
    };
  });

  const edges: Edge[] = pipeline.edges.map(({ from, fromPort, to }) => {
    const id = JSON.stringify([from, fromPort]);
    const source = pipeline.nodes.find((node) => node.id === from)!;

    return {
      id,
      source: from,
      sourceHandle: fromPort,
      target: to,
      selected: id === selectedEdge,
      ariaLabel: `${names.get(from)}의 ${portLabel(source, fromPort)}에서 ${names.get(to)}까지 가는 선`,
    };
  });

  function moveNodes(changes: NodeChangeset<StepNode>): void {
    const moves = [...changes].filter((change) => change.type === 'position');

    if (moves.length === 0) {
      return;
    }

    onChange((current) => {
      return moves.reduce((moved, { id, position }) => {
        return position ? moveNode(moved, id, position) : moved;
      }, current);
    }, 'move');

    if (moves.some(({ dragging }) => !dragging)) {
      onGroupEnd();
    }
  }

  function changeNodes(changes: NodeChangeset<StepNode>): void {
    moveNodes(changes);

    for (const change of changes) {
      if (change.type === 'dimensions' && change.dimensions) {
        const { id, dimensions } = change;

        setSizes((current) => ({ ...current, [id]: dimensions }));
      } else if (change.type === 'select') {
        const { id, selected: isSelected } = change;

        onSelect((current) => {
          if (isSelected) {
            return id;
          }

          return current === id ? undefined : current;
        });
      }
    }
  }

  function changeEdges(changes: EdgeChangeset): void {
    for (const change of changes) {
      if (change.type === 'select') {
        setSelectedEdge(change.selected ? change.id : undefined);
      }
    }
  }

  function remove({ nodes: removed, edges: cut }: { nodes: StepNode[]; edges: Edge[] }): void {
    onChange((current) => {
      const disconnected = cut.reduce((next, edge) => {
        return disconnect(next, edge.source, edge.sourceHandle!);
      }, current);

      return removed.reduce((next, node) => removeNode(next, node.id), disconnected);
    });
  }

  async function fadeOut({ nodes: removed }: { nodes: StepNode[] }): Promise<boolean> {
    const cards = removed.map(({ id }) => {
      return document.querySelector(`.react-flow__node[data-id="${id}"] > div`);
    });

    await Promise.all(cards.map((card) => card && leave(card)));

    return true;
  }

  return (
    <ReactFlow
      ariaLabelConfig={ARIA_LABELS}
      deleteKeyCode={DELETE_KEYS}
      edges={edges}
      fitView
      fitViewOptions={{ maxZoom: 1 }}
      isValidConnection={({ source, sourceHandle, target }) => {
        return reconnectProblem(pipeline, source, sourceHandle!, target) === undefined;
      }}
      nodeTypes={FLOW_NODE_TYPES}
      nodes={nodes}
      onBeforeDelete={fadeOut}
      onConnect={({ source, sourceHandle, target }) => {
        onChange((current) => connect(current, source, sourceHandle!, target));
      }}
      onConnectEnd={(_, { isValid, fromNode, fromHandle, toNode }) => {
        if (isValid || !fromNode || !fromHandle?.id || !toNode) {
          return;
        }

        const reason = reconnectProblem(pipeline, fromNode.id, fromHandle.id, toNode.id);

        if (reason !== undefined) {
          onRefuse(reason);
        }
      }}
      onDelete={remove}
      onEdgesChange={changeEdges}
      onInit={onReady}
      onNodeClick={onOpen}
      onNodesChange={changeNodes}
      onPaneClick={() => onSelect(undefined)}
      proOptions={{ hideAttribution: true }}
      selectNodesOnDrag={false}
    >
      <Background />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
