import { CopyPlus, Trash2, X } from 'lucide-react';
import type { CommandExample } from '../../../shared/command/index.ts';
import type { PipelineSummary, ProgramSummary } from '../../../shared/ipc/index.ts';
import {
  declaredNames,
  isShown,
  loopBodies,
  loopTypesAt,
  NODE_TYPES,
  portsOf,
  parametersOf,
  portLabel,
  type Pipeline,
} from '../../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { connect, disconnect, reconnectProblem, setOption, setTrigger } from './draft.ts';
import { nodeNames } from './names.ts';
import { NODE_ICONS } from './node-style.ts';
import { FunctionFields } from './function-fields.tsx';
import { OptionField } from './option-field.tsx';

const TRIGGERS = Object.entries(NODE_TYPES)
  .filter(([, nodeType]) => nodeType.trigger)
  .map(([value, { label }]) => ({ value, label }));

interface Props {
  pipeline: Pipeline;
  pipelines: readonly PipelineSummary[];
  programs: readonly ProgramSummary[];
  nodeId?: string;
  onClose: () => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  duplicateShortcut: string;
  onChange: (update: (current: Pipeline) => Pipeline) => void;
  run: (command: () => Promise<void>) => void;
}

export function OptionPanel(props: Props) {
  const { pipeline, programs, nodeId, onClose, onRemove, onChange, run } = props;
  const { onDuplicate, duplicateShortcut } = props;
  const node = pipeline.nodes.find((candidate) => candidate.id === nodeId);

  if (node === undefined) {
    return null;
  }

  const { id } = node;
  const { trigger, options } = NODE_TYPES[node.type];
  const outputs = portsOf(node);
  const targets = pipeline.nodes.filter((other) => !NODE_TYPES[other.type].trigger);
  const names = nodeNames(pipeline);
  const loopNames = Object.keys(loopTypesAt(loopBodies(pipeline), id));
  const extractedNames = [
    ...declaredNames(pipeline.nodes),
    ...loopNames,
    ...Object.keys(parametersOf(pipeline)),
  ];
  const variableNames = Object.keys(pipeline.variables ?? {});

  const Icon = NODE_ICONS[node.type];

  const hasExtension = node.options.extension !== undefined;

  function applyExample(example: CommandExample): void {
    onChange((current) => {
      const withArguments = setOption(current, id, 'arguments', example.arguments);

      if (hasExtension) {
        return withArguments;
      }

      return setOption(withArguments, id, 'extension', example.extension);
    });
  }

  return (
    <div
      key={id}
      className="flex animate-in flex-col gap-5 p-4 fade-in-0 motion-reduce:animate-none"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Icon aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            className="font-semibold focus-visible:ring-2 focus-visible:ring-ring"
            data-node-heading
            tabIndex={-1}
          >
            {names.get(id)}
          </h2>
          <p className="truncate font-mono text-xs text-muted-foreground">{id}</p>
        </div>
        <Button aria-label="옵션 닫기" onClick={onClose} size="icon-sm" variant="ghost">
          <X aria-hidden />
        </Button>
      </div>

      {trigger && (
        <div className="flex flex-col gap-2">
          <span className="font-medium">시작 방법</span>
          <Select
            aria-label="시작 방법"
            className="w-full"
            onValueChange={(type) => onChange((current) => setTrigger(current, id, type))}
            options={TRIGGERS}
            value={node.type}
          />
        </div>
      )}

      {(node.type === 'call' || node.type === 'function') && (
        <FunctionFields
          node={node}
          pipeline={pipeline}
          pipelines={props.pipelines}
          update={(fields) =>
            onChange((current) =>
              Object.entries(fields).reduce(
                (draft, [key, value]) => setOption(draft, id, key, value),
                current,
              ),
            )
          }
        />
      )}

      {Object.entries(options)
        .filter(
          ([, field]) =>
            !['pipeline', 'parameters', 'callArguments'].includes(field.input) &&
            isShown(node, field),
        )
        .map(([key, field]) => (
          <OptionField
            key={`${id}-${key}`}
            extractedNames={extractedNames}
            field={field}
            variableNames={variableNames}
            programs={programs}
            onChange={(value) => onChange((current) => setOption(current, id, key, value))}
            onExample={applyExample}
            run={run}
            value={node.options[key]}
          />
        ))}

      {outputs.map((port) => {
        const edge = pipeline.edges.find(({ from, fromPort }) => from === id && fromPort === port);
        let title = outputs.length > 1 ? `${portLabel(node, port)}일 때 다음 단계` : '다음 단계';

        if (port === 'body' || port === 'done') {
          title = portLabel(node, port);
        }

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
                  const name = names.get(target.id)!;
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
        <div className="flex gap-2">
          <Button
            className="flex-1"
            onClick={() => onDuplicate(id)}
            title={`복제 (${duplicateShortcut})`}
            variant="outline"
          >
            <CopyPlus aria-hidden className="size-4" />
            복제
          </Button>
          <Button className="flex-1" onClick={() => onRemove(id)} variant="outline">
            <Trash2 aria-hidden className="size-4" />
            노드 삭제
          </Button>
        </div>
      )}
    </div>
  );
}
