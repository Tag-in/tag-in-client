import { folderTrigger, NODE_TYPES, outputsOf } from '../node-types/index.ts';
import { nextNode } from '../traverse.ts';
import type { Pipeline, PipelineNode } from '../types.ts';
import type { Finding, PipelineCheck } from './types.ts';

const BROAD_FOLDERS = [
  /^$/,
  /^[a-z]:$/,
  /^\/users\/[^/]+$/,
  /^\/home\/[^/]+$/,
  /^[a-z]:\/users\/[^/]+$/,
];

function folderKey(path: string): string {
  return path.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase();
}

function folderOptionsOf(node: PipelineNode): string[] {
  const fields = Object.entries(NODE_TYPES[node.type].options);
  const folders = fields.filter(([, field]) => field.input === 'folder');

  return folders.flatMap(([key]) => {
    const value = node.options[key];

    return typeof value === 'string' ? [value] : [];
  });
}

function isWatched(watchKey: string, depth: number, folder: string): boolean {
  const key = folderKey(folder);

  if (key === watchKey) {
    return true;
  }

  if (!key.startsWith(`${watchKey}/`)) {
    return false;
  }

  const levels = key.slice(watchKey.length + 1).split('/').length;

  return levels <= depth;
}

function watchedFolder(pipeline: Pipeline): { trigger: PipelineNode; folder: string } | undefined {
  const trigger = folderTrigger(pipeline);
  const folder = trigger?.options.folder;

  if (trigger === undefined || typeof folder !== 'string') {
    return undefined;
  }

  return { trigger, folder };
}

export const outputLoopCheck: PipelineCheck = {
  id: 'output-loop',
  level: 'warn',
  run: (pipeline): Finding[] => {
    const watched = watchedFolder(pipeline);

    if (watched === undefined) {
      return [];
    }

    const watchKey = folderKey(watched.folder);
    const depth =
      typeof watched.trigger.options.depth === 'number' ? watched.trigger.options.depth : 0;
    const others = pipeline.nodes.filter(
      (node) => node.id !== watched.trigger.id && node.type !== 'forEach',
    );

    return others.flatMap((node) => {
      const looping = folderOptionsOf(node).filter((folder) => isWatched(watchKey, depth, folder));

      return looping.map(() => ({
        nodeId: node.id,
        message: '결과가 감시 폴더 안으로 돌아와 같은 파일을 다시 처리할 수 있습니다',
      }));
    });
  },
};

export const trashAllCheck: PipelineCheck = {
  id: 'trash-all',
  level: 'warn',
  run: (pipeline): Finding[] => {
    const trigger = folderTrigger(pipeline);
    let node = trigger && nextNode(pipeline, trigger);

    while (node !== undefined) {
      if (node.type === 'trash' && node.options.only !== undefined) {
        return [];
      }

      if (node.type === 'trash') {
        return [{ nodeId: node.id, message: '조건 없이 들어온 모든 파일을 휴지통으로 보냅니다' }];
      }

      const isStraight = outputsOf(node).length === 1 && outputsOf(node)[0] === 'out';

      if (!isStraight) {
        return [];
      }

      node = nextNode(pipeline, node);
    }

    return [];
  },
};

export const broadWatchCheck: PipelineCheck = {
  id: 'broad-watch',
  level: 'warn',
  run: (pipeline): Finding[] => {
    const watched = watchedFolder(pipeline);

    if (watched === undefined) {
      return [];
    }

    const key = folderKey(watched.folder);
    const isBroad = BROAD_FOLDERS.some((pattern) => pattern.test(key));

    if (!isBroad) {
      return [];
    }

    return [{ nodeId: watched.trigger.id, message: '감시 폴더가 홈 폴더나 루트라 너무 넓습니다' }];
  },
};
