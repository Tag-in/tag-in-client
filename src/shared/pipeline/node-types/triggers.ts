import type { NodeType } from '../types.ts';
import { scheduleProblem } from './problems.ts';

export const TRIGGER_TYPES: Record<string, NodeType> = {
  function: {
    label: '함수',
    trigger: true,
    outputs: ['out'],
    options: { parameters: { label: '매개변수', input: 'parameters' } },
  },
  watch: {
    label: '폴더 감시',
    trigger: true,
    outputs: ['out'],
    options: {
      folder: { label: '감시 폴더', input: 'folder' },
      depth: { label: '하위 폴더', input: 'depth', optional: true },
    },
  },
  schedule: {
    label: '예약 실행',
    trigger: true,
    outputs: ['out'],
    options: {
      folder: { label: '대상 폴더', input: 'folder' },
      depth: { label: '하위 폴더', input: 'depth', optional: true },
      repeat: {
        label: '반복',
        input: 'choice',
        choices: {
          daily: '매일',
          weekly: '매주',
          interval: '일정한 간격',
          seconds: '초 단위 간격',
          cron: 'cron식',
        },
      },
      weekday: {
        label: '요일',
        input: 'choice',
        optional: true,
        emptyLabel: '요일 고르기',
        choices: {
          '1': '월요일',
          '2': '화요일',
          '3': '수요일',
          '4': '목요일',
          '5': '금요일',
          '6': '토요일',
          '0': '일요일',
        },
        shownWhen: { key: 'repeat', values: ['weekly'] },
      },
      time: {
        label: '시각',
        input: 'time',
        optional: true,
        shownWhen: { key: 'repeat', values: ['daily', 'weekly'] },
      },
      every: {
        label: '간격(분)',
        input: 'interval',
        optional: true,
        shownWhen: { key: 'repeat', values: ['interval'] },
      },
      seconds: {
        label: '간격(초)',
        input: 'seconds',
        optional: true,
        shownWhen: { key: 'repeat', values: ['seconds'] },
      },
      cron: {
        label: 'cron식',
        input: 'text',
        optional: true,
        shownWhen: { key: 'repeat', values: ['cron'] },
      },
    },
    problem: scheduleProblem,
  },
  manual: {
    label: '직접 실행',
    trigger: true,
    outputs: ['out'],
    options: {},
  },
};
