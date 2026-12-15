import type { CommandOptions } from '../actions/index.ts';
import type { Pipeline } from '../pipeline/index.ts';
import { approvalHash } from '../program/index.ts';
import type { LibraryState } from './types.ts';

export function commandsOf(pipeline: Pipeline): CommandOptions[] {
  const nodes = pipeline.nodes.filter((node) => node.type === 'command');

  return nodes.map((node) => node.options as unknown as CommandOptions);
}

export function usesProgram(pipeline: Pipeline, programId: string): boolean {
  const commands = commandsOf(pipeline);

  return commands.some((command) => command.program === programId);
}

export function commandState(
  pipeline: Pipeline,
  state: LibraryState,
): 'program' | 'approval' | undefined {
  let result: 'approval' | undefined;

  for (const options of commandsOf(pipeline)) {
    const program = state.programs.find((candidate) => candidate.id === options.program);

    if (program === undefined) {
      return 'program';
    }

    if (!state.approvals.includes(approvalHash(program.sha256, options))) {
      result = 'approval';
    }
  }

  return result;
}
