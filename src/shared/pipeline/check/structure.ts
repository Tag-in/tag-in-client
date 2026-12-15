import { parsePipeline } from '../parse.ts';
import type { PipelineCheck } from './types.ts';

export const nameCheck: PipelineCheck = {
  id: 'name',
  level: 'block',
  run: ({ name }) => (name.trim() === '' ? [{ message: '파이프라인 이름을 입력해 주세요' }] : []),
};

export const structureCheck: PipelineCheck = {
  id: 'structure',
  level: 'block',
  run: (pipeline) => {
    try {
      parsePipeline(pipeline);

      return [];
    } catch (error) {
      return [{ message: (error as Error).message }];
    }
  },
};
