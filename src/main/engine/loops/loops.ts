import { setImmediate } from 'node:timers/promises';
import type { Value } from '../../../shared/expression/index.ts';
import {
  loopBindings,
  loopBodies,
  nextNode,
  type Pipeline,
  type PipelineNode,
} from '../../../shared/pipeline/index.ts';
import { CANCELLED } from '../actions/index.ts';
import { assertAllowed } from '../path-check/index.ts';
import { evaluateForFile } from '../template/index.ts';
import type { RunScope } from '../variables/index.ts';
import type { executionBudget } from './budget.ts';
import { folderFiles, hasFile, iterationSource, type IterationSource } from './source.ts';

interface LoopFrame {
  node: PipelineNode;
  path: string;
  outside: Map<string, Value | undefined>;
  source?: IterationSource;
  index: number;
  broken: boolean;
}

interface LoopOptions {
  pipeline: Pipeline;
  scope: RunScope;
  allowedDirs: readonly string[];
  budget: ReturnType<typeof executionBudget>;
  isStopped: () => boolean;
  isGone?: (path: string) => Promise<boolean>;
  listFolder?: (path: string) => Promise<string[]>;
}

export function createLoops(options: LoopOptions) {
  const { pipeline, scope, allowedDirs, budget, isStopped } = options;
  const bodies = loopBodies(pipeline);
  const frames: LoopFrame[] = [];

  function restore(frame: LoopFrame): void {
    for (const [name, value] of frame.outside) {
      if (value === undefined) {
        delete scope.variables[name];
      } else {
        scope.variables[name] = value;
      }
    }
  }

  function leave(frame: LoopFrame): void {
    restore(frame);
    frames.pop();
  }

  function assertRunning(): void {
    if (isStopped()) {
      throw new Error(CANCELLED);
    }
  }

  return {
    get depth() {
      return frames.length;
    },

    resume(node: PipelineNode | undefined, path: string) {
      const frame = frames.at(-1);

      if (frame === undefined || node === frame.node) {
        return { node, path };
      }

      if (node !== undefined && bodies.get(frame.node.id)?.nodes.has(node.id)) {
        return { node, path };
      }

      restore(frame);

      if (frame.node.type === 'while') {
        frame.path = path;
      }

      return { node: frame.node, path: frame.path };
    },

    jump(node: PipelineNode): void {
      const frame = frames.at(-1);

      if (frame === undefined) {
        throw new Error('반복 제어 노드는 반복 본문 안에 놓아야 합니다');
      }

      frame.broken = node.type === 'break';
    },

    fail(node: PipelineNode): void {
      const frame = frames.at(-1);

      if (frame?.node === node) {
        leave(frame);
      }
    },

    async advance(node: PipelineNode, path: string, statPath = path) {
      let frame = frames.at(-1);

      if (frame?.node !== node) {
        const outside = new Map<string, Value | undefined>();
        const bindings = loopBindings(node);

        for (const [name] of bindings) {
          outside.set(
            name,
            Object.hasOwn(scope.variables, name) ? scope.variables[name] : undefined,
          );
        }

        frame = { node, path, outside, index: 0, broken: false };
        frames.push(frame);

        if (node.type === 'forEach') {
          const list =
            options.listFolder ??
            ((folder: string) => {
              return folderFiles(folder, allowedDirs, isStopped);
            });
          frame.source = await iterationSource(node, path, statPath, list);
        }
      }

      assertRunning();

      let item: Value | undefined;

      if (!frame.broken && frame.source === undefined) {
        const condition = await evaluateForFile(
          String(node.options.condition),
          path,
          '반복 조건',
          statPath,
        );

        if (typeof condition !== 'boolean') {
          throw new Error('반복 조건은 참 또는 거짓이어야 합니다');
        }

        if (condition) {
          item = true;
        }
      }

      if (!frame.broken && frame.source !== undefined) {
        item = await frame.source.next();

        while (frame.source.folder && typeof item === 'string') {
          assertRunning();

          await assertAllowed(item, allowedDirs);

          const exists =
            options.isGone === undefined ? await hasFile(item) : !(await options.isGone(item));

          if (exists) {
            break;
          }

          item = await frame.source.next();
        }
      }

      if (item === undefined) {
        leave(frame);

        return { node: nextNode(pipeline, node, 'done'), path: frame.path, port: 'done' };
      }

      budget.count();

      if (budget.iterations % 32 === 1) {
        await setImmediate();
      }

      assertRunning();

      if (frame.source !== undefined) {
        const { itemName, indexName } = node.options;

        Object.defineProperty(scope.variables, String(itemName), {
          configurable: true,
          enumerable: true,
          writable: true,
          value: item,
        });
        Object.defineProperty(scope.variables, String(indexName), {
          configurable: true,
          enumerable: true,
          writable: true,
          value: frame.index,
        });
      }

      frame.index += 1;
      const current = frame.source?.folder ? String(item) : frame.path;
      const target = nextNode(pipeline, node, 'body');

      return { node: target, path: current, port: 'body' };
    },
  };
}
