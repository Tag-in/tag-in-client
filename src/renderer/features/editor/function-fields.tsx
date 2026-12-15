import { Plus, Trash2 } from 'lucide-react';
import type { PipelineSummary } from '../../../shared/ipc/index.ts';
import {
  argumentsOf,
  functionTrigger,
  parametersOf,
  PARAMETER_TYPES,
  type Pipeline,
  type PipelineNode,
  type VariableKind,
} from '../../../shared/pipeline/index.ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const TYPES = Object.entries(PARAMETER_TYPES).map(([value, label]) => ({ value, label }));

const DEFAULT_ARGUMENTS: Record<VariableKind, string> = {
  number: '0',
  text: '""',
  bool: 'false',
  list: '[]',
  map: '{}',
};

interface Props {
  pipeline: Pipeline;
  pipelines: readonly PipelineSummary[];
  node: PipelineNode;
  update: (options: Record<string, unknown>) => void;
}

export function FunctionFields({ pipeline, pipelines, node, update }: Props) {
  if (node.type === 'function') {
    const parameters = parametersOf(pipeline);

    function addParameter(): void {
      let number = 1;

      while (Object.hasOwn(parameters, `인자${number}`)) {
        number += 1;
      }

      update({ parameters: { ...parameters, [`인자${number}`]: 'text' } });
    }

    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">매개변수</legend>
        {Object.entries(parameters).map(([name, kind]) => (
          <div className="flex min-w-0 items-center gap-1" key={name}>
            <Input
              aria-label={`매개변수 이름 ${name}`}
              className="min-w-0 flex-1 font-mono"
              defaultValue={name}
              onBlur={(event) => {
                const input = event.currentTarget;
                const next = input.value.trim();

                if (next === name) {
                  return;
                }

                if (next === '' || Object.hasOwn(parameters, next)) {
                  input.value = name;

                  return;
                }

                const renamed = Object.entries(parameters).map(([key, type]) => {
                  return [key === name ? next : key, type] as const;
                });

                update({ parameters: Object.fromEntries(renamed) });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
            />
            <Select
              aria-label={`${name} 타입`}
              onValueChange={(value) => update({ parameters: { ...parameters, [name]: value } })}
              options={TYPES}
              value={kind}
            />
            <Button
              aria-label={`${name} 삭제`}
              onClick={() => {
                const rest = { ...parameters };

                delete rest[name];
                update({ parameters: rest });
              }}
              size="icon-sm"
              variant="ghost"
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button onClick={addParameter} size="sm" variant="outline">
          <Plus aria-hidden />
          매개변수 추가
        </Button>
      </fieldset>
    );
  }

  const choices = pipelines
    .filter((candidate) => candidate.id !== pipeline.id && candidate.parameters !== undefined)
    .map(({ id, name, parameters }) => ({ id, name, parameters: parameters! }));

  if (functionTrigger(pipeline) !== undefined) {
    choices.unshift({ id: pipeline.id, name: pipeline.name, parameters: parametersOf(pipeline) });
  }

  const id = String(node.options.pipeline ?? '');
  const target = choices.find((choice) => choice.id === id);
  const args = argumentsOf(node);
  const parameters = Object.entries(target?.parameters ?? {});
  const needsRefresh =
    Object.keys(args).length !== parameters.length ||
    parameters.some(([name]) => !Object.hasOwn(args, name));

  function matchArguments(entries: [string, VariableKind][]): Record<string, string> {
    return Object.fromEntries(
      entries.map(([name, kind]) => [
        name,
        Object.hasOwn(args, name) ? args[name] : DEFAULT_ARGUMENTS[kind],
      ]),
    );
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-medium">함수 파이프라인</legend>
      <Select
        aria-label="함수 파이프라인"
        className="w-full"
        onValueChange={(value) => {
          const selected = choices.find((choice) => choice.id === value);
          const entries = Object.entries(selected?.parameters ?? {});
          const next = matchArguments(entries);

          update({ pipeline: value, arguments: next });
        }}
        options={[
          { value: '', label: '함수 선택' },
          ...choices.map(({ id, name }) => ({ value: id, label: name })),
          ...(id !== '' && target === undefined
            ? [{ value: id, label: `찾을 수 없음 (${id})` }]
            : []),
        ]}
        value={id}
      />
      {target !== undefined && needsRefresh && (
        <Button
          onClick={() => update({ arguments: matchArguments(parameters) })}
          size="sm"
          variant="outline"
        >
          함수 선언에 맞춰 인자 갱신
        </Button>
      )}
      {parameters.map(([name, kind]) => (
        <label className="flex flex-col gap-1" key={name}>
          {name} ({PARAMETER_TYPES[kind]} 식)
          <Input
            className="font-mono"
            onChange={(event) =>
              update({ arguments: { ...matchArguments(parameters), [name]: event.target.value } })
            }
            value={Object.hasOwn(args, name) ? args[name] : ''}
          />
        </label>
      ))}
    </fieldset>
  );
}
