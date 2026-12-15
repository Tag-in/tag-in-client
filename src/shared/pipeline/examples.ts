import { UNSET_FOLDER } from './share.ts';
import type { Pipeline, PipelineNode } from './types.ts';

export interface PipelineExample {
  key: string;
  description: string;
  pipeline: Pipeline;
}

function node(
  id: string,
  type: string,
  options: Record<string, unknown>,
  column: number,
): PipelineNode {
  return { id, type, options, position: { x: column, y: 0 } };
}

function watchNode(): PipelineNode {
  return node('watch', 'watch', { folder: UNSET_FOLDER }, 0);
}

function example(name: string, nodes: PipelineNode[], edges: Pipeline['edges']): Pipeline {
  return { schemaVersion: 1, id: 'example', name, nodes, edges };
}

export const PIPELINE_EXAMPLES: readonly PipelineExample[] = [
  {
    key: 'downloads',
    description: '들어온 파일을 이미지, 문서 같은 종류별 폴더로 옮깁니다',
    pipeline: example(
      '다운로드 정리',
      [watchNode(), node('move', 'move', { folder: UNSET_FOLDER, subfolder: '${kind}' }, 200)],
      [{ from: 'watch', fromPort: 'out', to: 'move' }],
    ),
  },
  {
    key: 'photos',
    description: '사진을 찍은 해와 달 폴더로 옮깁니다. 날짜가 없으면 수정일을 씁니다',
    pipeline: example(
      '사진 날짜별 분류',
      [
        watchNode(),
        node(
          'photo',
          'condition',
          { rule: { op: 'match', field: 'kind', cmp: 'is', value: '이미지' } },
          200,
        ),
        node(
          'move',
          'move',
          { folder: UNSET_FOLDER, subfolder: '${takenYear}/${takenMonth}' },
          400,
        ),
      ],
      [
        { from: 'watch', fromPort: 'out', to: 'photo' },
        { from: 'photo', fromPort: 'true', to: 'move' },
      ],
    ),
  },
  {
    key: 'receipts',
    description: '이름에 영수증이 든 파일만 해와 달 폴더로 옮깁니다',
    pipeline: example(
      '영수증 모으기',
      [
        watchNode(),
        node(
          'receipt',
          'condition',
          { rule: { op: 'match', field: 'name', cmp: 'wildcard', value: '*영수증*' } },
          200,
        ),
        node('move', 'move', { folder: UNSET_FOLDER, subfolder: '${year}/${month}' }, 400),
      ],
      [
        { from: 'watch', fromPort: 'out', to: 'receipt' },
        { from: 'receipt', fromPort: 'true', to: 'move' },
      ],
    ),
  },
];
