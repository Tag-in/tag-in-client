import { Trash2 } from 'lucide-react';
import type { ProgramSummary } from '../../../shared/ipc/index.ts';
import { NODE_TYPES, type Pipeline } from '../../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { connect, disconnect, reconnectProblem, removeNode, setOption } from './draft.ts';
import { PORT_LABELS } from './node-style.ts';
import { OptionField } from './option-field.tsx';

interface Props {
  pipeline: Pipeline;
  programs: readonly ProgramSummary[];
  selected?: string;
  onChange: (update: (current: Pipeline) => Pipeline) => void;
  run: (command: () => Promise<void>) => void;
}

export function OptionPanel({ pipeline, programs, selected, onChange, run }: Props) {
  const node = pipeline.nodes.find((candidate) => candidate.id === selected);

  if (node === undefined) {
    return <p className="p-3 text-muted-foreground">노드를 선택하면 옵션이 보입니다.</p>;
  }

  const { id } = node;
  const { label, trigger, outputs, options } = NODE_TYPES[node.type];
  const targets = pipeline.nodes.filter((other) => !NODE_TYPES[other.type].trigger);

  return (
    <div key={id} className="flex flex-col gap-4 p-3">
      <h2 className="font-semibold">
        {label} <span className="font-mono text-xs text-muted-foreground">{id}</span>
      </h2>

      {Object.entries(options).map(([key, field]) => (
        <OptionField
          key={key}
          field={field}
          programs={programs}
          onChange={(value) => onChange((current) => setOption(current, id, key, value))}
          run={run}
          value={node.options[key]}
        />
      ))}

      {outputs.map((port) => {
        const edge = pipeline.edges.find(({ from, fromPort }) => from === id && fromPort === port);
        const title = outputs.length > 1 ? `${PORT_LABELS[port]}일 때 다음 단계` : '다음 단계';

        return (
          <div key={port} className="flex flex-col gap-2">
            <span className="font-medium">{title}</span>
            <Select
              aria-label={title}
              className="w-full"
              onValueChange={(to) => {
                onChange((current) => {
                  return to === '' ? disconnect(current, id, port) : connect(current, id, port, to);
                });
              }}
              options={[
                { value: '', label: '연결 없음' },
                ...targets.map((target) => {
                  const problem = reconnectProblem(pipeline, id, port, target.id);
                  const name = `${NODE_TYPES[target.type].label} (${target.id})`;
                  const label = problem === undefined ? name : `${name}: ${problem}`;

                  return { value: target.id, label, disabled: problem !== undefined };
                }),
              ]}
              value={edge?.to ?? ''}
            />
          </div>
        );
      })}

      {!trigger && (
        <Button onClick={() => onChange((current) => removeNode(current, id))} variant="outline">
          <Trash2 aria-hidden className="size-4" />
          노드 삭제
        </Button>
      )}
    </div>
  );
}
