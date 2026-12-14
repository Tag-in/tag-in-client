import { useState, type Dispatch, type SetStateAction } from 'react';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import type { Edge, EdgeChangeset, NodeChangeset, ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { NODE_TYPES, type Pipeline } from '../../../shared/pipeline/index.ts';
import { connect, disconnect, moveNode, reconnectProblem, removeNode } from './draft.ts';
import { FlowNode, type StepNode } from './flow-node.tsx';
import { PORT_LABELS } from './node-style.ts';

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
  onSelect: Dispatch<SetStateAction<string | undefined>>;
  onChange: (update: (current: Pipeline) => Pipeline) => void;
  onRefuse: (reason: string) => void;
  onReady: (instance: ReactFlowInstance<StepNode>) => void;
}

export function Canvas({ pipeline, selected, onSelect, onChange, onRefuse, onReady }: Props) {
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [selectedEdge, setSelectedEdge] = useState<string>();

  const nodes: StepNode[] = pipeline.nodes.map((node) => ({
    id: node.id,
    type: 'step',
    position: node.position,
    data: { node },
    measured: sizes[node.id],
    selected: node.id === selected,
    deletable: !NODE_TYPES[node.type].trigger,
    ariaLabel: `${NODE_TYPES[node.type].label} ${node.id}`,
  }));

  const edges: Edge[] = pipeline.edges.map(({ from, fromPort, to }) => {
    const id = JSON.stringify([from, fromPort]);

    return {
      id,
      source: from,
      sourceHandle: fromPort,
      target: to,
      selected: id === selectedEdge,
      ariaLabel: `${from}의 ${PORT_LABELS[fromPort]}에서 ${to}로 가는 선`,
    };
  });

  function changeNodes(changes: NodeChangeset<StepNode>): void {
    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        const { id, position } = change;

        onChange((current) => moveNode(current, id, position));
      } else if (change.type === 'dimensions' && change.dimensions) {
        const { id, dimensions } = change;

        setSizes((current) => ({ ...current, [id]: dimensions }));
      } else if (change.type === 'remove') {
        onChange((current) => removeNode(current, change.id));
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
      } else if (change.type === 'remove') {
        const [from, fromPort] = JSON.parse(change.id) as [string, string];

        onChange((current) => disconnect(current, from, fromPort));
      }
    }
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
      onEdgesChange={changeEdges}
      onInit={onReady}
      onNodesChange={changeNodes}
      onPaneClick={() => onSelect(undefined)}
      proOptions={{ hideAttribution: true }}
    >
      <Background />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
