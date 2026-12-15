import { z, type ZodType } from 'zod';
import type { AgentTool, ToolSpec } from './types.ts';

interface ToolDefinition<Input> {
  name: string;
  label: string;
  description: string;
  input: ZodType<Input>;
  run(input: Input): Promise<unknown>;
}

export function defineTool<Input>(definition: ToolDefinition<Input>): AgentTool {
  async function run(value: unknown): Promise<unknown> {
    const parsed = definition.input.safeParse(value);

    if (!parsed.success) {
      throw new Error(`입력이 올바르지 않습니다.\n${z.prettifyError(parsed.error)}`);
    }

    return definition.run(parsed.data);
  }

  return { ...definition, run };
}

export function toSpec(tool: AgentTool): ToolSpec {
  const schema: Record<string, unknown> = { ...z.toJSONSchema(tool.input) };

  delete schema.$schema;

  return { name: tool.name, description: tool.description, schema };
}
