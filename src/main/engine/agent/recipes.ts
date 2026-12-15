export interface Recipe {
  goal: string;
  pipeline: {
    name: string;
    nodes: { id: string; type: string; options: Record<string, unknown> }[];
    edges: { from: string; fromPort: string; to: string }[];
  };
}

export const RECIPE_INBOX = 'C:\\감시폴더';

export const RECIPE_TARGET = 'C:\\정리폴더';

const watch = { id: 'watch', type: 'watch', options: { folder: RECIPE_INBOX } };

function extensionIs(value: string) {
  return { op: 'match', field: 'extension', cmp: 'is', value };
}

export const RECIPES: readonly Recipe[] = [
  {
    goal: '확장자가 mp4 또는 mov인 파일만 다른 폴더로 옮긴다 (조건의 false는 연결하지 않으면 그대로 남는다)',
    pipeline: {
      name: '동영상 옮기기',
      nodes: [
        watch,
        {
          id: 'isVideo',
          type: 'condition',
          options: { rule: { op: 'or', rules: [extensionIs('mp4'), extensionIs('mov')] } },
        },
        { id: 'move', type: 'move', options: { folder: RECIPE_TARGET, subfolder: '동영상' } },
      ],
      edges: [
        { from: 'watch', fromPort: 'out', to: 'isVideo' },
        { from: 'isVideo', fromPort: 'true', to: 'move' },
      ],
    },
  },
  {
    goal: '모든 파일을 종류(이미지, 문서, 음악 등) 이름의 하위 폴더로 옮긴다',
    pipeline: {
      name: '종류별 정리',
      nodes: [
        watch,
        { id: 'move', type: 'move', options: { folder: RECIPE_TARGET, subfolder: '${kind}' } },
      ],
      edges: [{ from: 'watch', fromPort: 'out', to: 'move' }],
    },
  },
  {
    goal: '이름에 "invoice"가 든 파일만 연/월 하위 폴더로 옮긴다',
    pipeline: {
      name: '청구서 모으기',
      nodes: [
        watch,
        {
          id: 'isInvoice',
          type: 'condition',
          options: { rule: { op: 'match', field: 'name', cmp: 'wildcard', value: '*invoice*' } },
        },
        {
          id: 'move',
          type: 'move',
          options: { folder: RECIPE_TARGET, subfolder: '${year}/${month}' },
        },
      ],
      edges: [
        { from: 'watch', fromPort: 'out', to: 'isInvoice' },
        { from: 'isInvoice', fromPort: 'true', to: 'move' },
      ],
    },
  },
  {
    goal: 'hwp 파일만 이름 뒤에 수정일을 붙인다 (확장자는 자동으로 유지된다)',
    pipeline: {
      name: '한글 문서 날짜 붙이기',
      nodes: [
        watch,
        { id: 'isHwp', type: 'condition', options: { rule: extensionIs('hwp') } },
        { id: 'rename', type: 'rename', options: { template: '${name}_${date}' } },
      ],
      edges: [
        { from: 'watch', fromPort: 'out', to: 'isHwp' },
        { from: 'isHwp', fromPort: 'true', to: 'rename' },
      ],
    },
  },
  {
    goal: '음악은 한 폴더로, 동영상은 다른 폴더로 옮기고 나머지는 휴지통으로 보낸다 (여러 갈래는 switch와 else)',
    pipeline: {
      name: '미디어 나누기',
      nodes: [
        watch,
        {
          id: 'byKind',
          type: 'switch',
          options: {
            cases: [
              {
                id: 'case-1',
                name: '음악',
                rule: { op: 'match', field: 'kind', cmp: 'is', value: '음악' },
              },
              {
                id: 'case-2',
                name: '동영상',
                rule: { op: 'match', field: 'kind', cmp: 'is', value: '동영상' },
              },
            ],
          },
        },
        { id: 'music', type: 'move', options: { folder: RECIPE_TARGET, subfolder: '음악' } },
        { id: 'video', type: 'move', options: { folder: RECIPE_TARGET, subfolder: '동영상' } },
        { id: 'trash', type: 'trash', options: {} },
      ],
      edges: [
        { from: 'watch', fromPort: 'out', to: 'byKind' },
        { from: 'byKind', fromPort: 'case-1', to: 'music' },
        { from: 'byKind', fromPort: 'case-2', to: 'video' },
        { from: 'byKind', fromPort: 'else', to: 'trash' },
      ],
    },
  },
  {
    goal: '100KB보다 작은 csv 파일만 zip으로 압축해 보관 폴더에 둔다 (and로 조건 묶기, 크기는 바이트)',
    pipeline: {
      name: '작은 csv 압축',
      nodes: [
        watch,
        {
          id: 'smallCsv',
          type: 'condition',
          options: {
            rule: {
              op: 'and',
              rules: [
                extensionIs('csv'),
                { op: 'match', field: 'size', cmp: 'atMost', value: 102_400 },
              ],
            },
          },
        },
        { id: 'zip', type: 'zip', options: { folder: RECIPE_TARGET, subfolder: '보관' } },
      ],
      edges: [
        { from: 'watch', fromPort: 'out', to: 'smallCsv' },
        { from: 'smallCsv', fromPort: 'true', to: 'zip' },
      ],
    },
  },
];
