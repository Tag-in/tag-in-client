import { NODE_TYPES } from './node-types/index.ts';
import { parsePipeline } from './parse.ts';
import type { Pipeline, PipelineNode } from './types.ts';

export const UNSET_FOLDER = '/폴더를 지정해 주세요';

export const UNSET_PROGRAM = '프로그램을 지정해 주세요';

export const EXPORTED_ID = 'exported';

function withoutLocalPaths(node: PipelineNode): PipelineNode {
  const options = { ...node.options };

  for (const [key, field] of Object.entries(NODE_TYPES[node.type].options)) {
    if ((field.input === 'folder' || field.input === 'folders') && field.optional) {
      delete options[key];
    }

    if (field.input === 'folder' && !field.optional) {
      options[key] = UNSET_FOLDER;
    }

    if (field.input === 'password' && key in options) {
      options[key] = 'unset';
    }

    if (field.input === 'program') {
      options[key] = UNSET_PROGRAM;
    }
  }

  return { ...node, options };
}

export function exportPipeline(pipeline: Pipeline): Pipeline {
  const nodes = pipeline.nodes.map(withoutLocalPaths);

  return { ...pipeline, id: EXPORTED_ID, nodes };
}

export function importPipeline(value: unknown, id: string): Pipeline {
  const parsed = parsePipeline(value);
  const nodes = parsed.nodes.map(withoutLocalPaths);

  return { ...parsed, id, nodes };
}

export function numberedName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) {
    return name;
  }

  let number = 2;

  while (taken.includes(`${name} (${number})`)) {
    number += 1;
  }

  return `${name} (${number})`;
}
