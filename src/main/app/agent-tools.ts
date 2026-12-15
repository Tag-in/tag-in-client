import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { z } from 'zod';
import { comparatorsOf, FIELDS } from '../../shared/condition/index.ts';
import {
  START_VIEWS,
  THEME_MODES,
  type StartView,
  type ThemeMode,
} from '../../shared/ipc/index.ts';
import {
  folderOptions,
  NODE_TYPES,
  PIPELINE_EXAMPLES,
  type Pipeline,
} from '../../shared/pipeline/index.ts';
import { KINDS } from '../../shared/template/index.ts';
import { defineTool, type AgentTool } from '../engine/agent/index.ts';
import { runGate } from '../engine/gate/index.ts';
import type { Library } from '../engine/library/index.ts';
import { assertAllowed } from '../engine/path-check/index.ts';
import { parsePipeline } from '../engine/pipeline/index.ts';
import { listSources, previewPipeline } from '../engine/preview/index.ts';
import { currentRuntime } from '../engine/runtime/index.ts';
import { chooseFolder, chooseRunTargets } from './dialogs.ts';
import { runManually } from './manual-run.ts';
import type { Monitoring } from './monitoring.ts';

export interface AgentToolDeps {
  library: Library;
  monitoring: Monitoring;
  pickedFolders: Set<string>;
  requestApproval(id: string): Promise<void>;
  allowPipelineFolders(id: string): Promise<boolean>;
  removePipeline(id: string): Promise<boolean>;
  setPipelineEnabled(id: string, enabled: boolean): Promise<void>;
  changePreferences(change: { theme?: ThemeMode; startView?: StartView }): Promise<void>;
}

const ID = z.string().min(1).describe('파이프라인 id');

const NODE = z.object({
  id: z.string().min(1),
  type: z.string().min(1).describe('node_types의 type'),
  options: z.record(z.string(), z.unknown()),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

const EDGE = z.object({
  from: z.string().min(1),
  fromPort: z.string().min(1),
  to: z.string().min(1),
});

const DESIGN = z.object({
  name: z.string().trim().min(1).max(100),
  nodes: z.array(NODE).min(1).max(100),
  edges: z.array(EDGE).max(200),
});

const NODE_SPACING = 260;

const PREVIEW_FILES = 5;

const CONDITION_RULE = {
  format:
    "{ op: 'match', field, cmp, value } 하나, 또는 { op: 'and' | 'or', rules: [...] }, { op: 'not', rule }",
  notes: [
    'extension 값은 점 없이 소문자입니다 (예: "jpg")',
    'kind 값은 kinds 중 하나입니다',
    'name의 wildcard는 *와 ?를 씁니다 (예: "*영수증*")',
    '확장자·종류·이름 조건은 regex 대신 extension, kind, wildcard를 쓰세요',
    'size는 바이트, withinDays는 일 수, before·after는 YYYY-MM-DD입니다',
  ],
  examples: [
    {
      meaning: '확장자가 jpg 또는 png',
      rule: {
        op: 'or',
        rules: [
          { op: 'match', field: 'extension', cmp: 'is', value: 'jpg' },
          { op: 'match', field: 'extension', cmp: 'is', value: 'png' },
        ],
      },
    },
    { meaning: '이미지 파일', rule: { op: 'match', field: 'kind', cmp: 'is', value: '이미지' } },
    {
      meaning: '이름에 영수증이 든 파일',
      rule: { op: 'match', field: 'name', cmp: 'wildcard', value: '*영수증*' },
    },
  ],
};

type Design = z.infer<typeof DESIGN>;

function toPipeline(design: Design, id: string): Pipeline {
  const nodes = design.nodes.map((node, index) => ({
    ...node,
    position: node.position ?? { x: index * NODE_SPACING, y: 0 },
  }));

  return parsePipeline({ schemaVersion: 1, id, name: design.name, nodes, edges: design.edges });
}

function describeNodeTypes() {
  const types = Object.entries(NODE_TYPES).map(([type, definition]) => ({
    type,
    label: definition.label,
    isTrigger: definition.trigger === true,
    outputs: definition.outputs,
    options: definition.options,
  }));
  const examples = PIPELINE_EXAMPLES.map((example) => ({
    description: example.description,
    pipeline: example.pipeline,
  }));

  const fields = FIELDS.map((field) => ({ field, comparators: comparatorsOf(field) }));

  return { types, examples, conditionRule: { ...CONDITION_RULE, fields, kinds: KINDS } };
}

export function createAgentTools(deps: AgentToolDeps): AgentTool[] {
  const { library, monitoring, pickedFolders } = deps;

  async function trustedFolders(pipeline: Pipeline): Promise<Set<string>> {
    const { allowedFolders } = await library.active();
    const trusted = new Set([...pickedFolders, ...allowedFolders]);

    for (const folder of folderOptions(pipeline)) {
      const isAllowed = await assertAllowed(folder, allowedFolders).then(
        () => true,
        () => false,
      );

      if (isAllowed) {
        trusted.add(folder);
      }
    }

    return trusted;
  }

  async function checkBeforeSave(pipeline: Pipeline): Promise<string[]> {
    const { allowedFolders } = await library.active();
    const { findings } = await runGate(pipeline, allowedFolders, currentRuntime());
    const blocks = findings.filter((finding) => finding.level === 'block');

    if (blocks.length > 0) {
      const reasons = blocks.map((finding) => `- ${finding.message}`).join('\n');

      throw new Error(`저장 전 검사에서 막혀 저장하지 않았습니다.\n${reasons}`);
    }

    return findings.map((finding) => finding.message);
  }

  async function previewCurrent(pipeline: Pipeline) {
    const { allowedFolders } = await library.active();
    const sources = await listSources(pipeline, allowedFolders);
    const shown = sources.slice(0, PREVIEW_FILES);
    const files = await previewPipeline(pipeline, shown, allowedFolders);
    const results = files.map((file) => {
      const steps = file.steps.map((step) => `${step.operation} → ${step.to}`);

      return {
        file: basename(file.source),
        result: steps.length > 0 ? steps.join(' / ') : '변경 없음',
        error: file.error,
      };
    });

    return {
      note: '감시 폴더에 지금 있는 파일로 계산한 예상 결과입니다. 의도와 다르면 update_pipeline으로 고치세요.',
      total: sources.length,
      files: results,
    };
  }

  async function saveChecked(pipeline: Pipeline): Promise<void> {
    const trusted = await trustedFolders(pipeline);

    await library.save(pipeline, trusted);
    await deps.requestApproval(pipeline.id);
    await monitoring.sync();
  }

  return [
    defineTool({
      name: 'list_pipelines',
      label: '파이프라인 목록 확인',
      description: '파이프라인 목록과 켜짐 상태, 감시 폴더, 문제, 최근 실행을 봅니다.',
      input: z.object({}),
      run: async () => (await library.snapshot()).pipelines,
    }),

    defineTool({
      name: 'read_pipeline',
      label: '파이프라인 읽기',
      description: '파이프라인 하나의 전체 내용(노드, 선, 옵션)을 읽습니다.',
      input: z.object({ id: ID }),
      run: ({ id }) => library.read(id),
    }),

    defineTool({
      name: 'node_types',
      label: '노드 종류 확인',
      description: '노드 종류별 옵션 형식, 출력 이름, 파이프라인 예시를 봅니다.',
      input: z.object({}),
      run: async () => describeNodeTypes(),
    }),

    defineTool({
      name: 'test_pipeline',
      label: '파이프라인 시험',
      description:
        '저장하지 않고 설계를 검사하고, 감시 폴더에 지금 있는 파일로 예상 결과를 봅니다. 만들기 전에 확신이 없을 때 씁니다.',
      input: DESIGN,
      run: async (design) => {
        const pipeline = toPipeline(design, randomUUID());
        const { allowedFolders } = await library.active();
        const { findings } = await runGate(pipeline, allowedFolders, currentRuntime());
        const preview = await previewCurrent(pipeline);
        const problems = findings.map((finding) => `${finding.level}: ${finding.message}`);

        return {
          savable: findings.every((finding) => finding.level !== 'block'),
          problems,
          preview,
        };
      },
    }),

    defineTool({
      name: 'create_pipeline',
      label: '파이프라인 만들기',
      description:
        '새 파이프라인을 만듭니다. 저장 전 검사를 통과해야 하고, 꺼진 상태로 만들어집니다.',
      input: DESIGN,
      run: async (design) => {
        const pipeline = toPipeline(design, randomUUID());
        const warnings = await checkBeforeSave(pipeline);
        const name = await library.importText(JSON.stringify(pipeline));
        const { pipelines } = await library.snapshot();
        const created = pipelines.find((summary) => summary.name === name);

        if (created === undefined) {
          throw new Error('만든 파이프라인을 찾지 못했습니다');
        }

        const saved = { ...pipeline, id: created.id, name };

        await saveChecked(saved);

        const preview = await previewCurrent(saved);

        return { id: created.id, name, enabled: false, warnings, preview };
      },
    }),

    defineTool({
      name: 'update_pipeline',
      label: '파이프라인 고치기',
      description: '파이프라인 전체 내용을 새 내용으로 바꿔 저장합니다. 저장 전 검사를 거칩니다.',
      input: z.object({ id: ID, pipeline: DESIGN }),
      run: async ({ id, pipeline: design }) => {
        const pipeline = toPipeline(design, id);
        const warnings = await checkBeforeSave(pipeline);

        await saveChecked(pipeline);

        const preview = await previewCurrent(pipeline);

        return { id, saved: true, warnings, preview };
      },
    }),

    defineTool({
      name: 'set_pipeline_enabled',
      label: '파이프라인 켜기·끄기',
      description: '파이프라인을 켜거나 끕니다. 켜면 감시 폴더를 지켜보며 파일을 처리합니다.',
      input: z.object({ id: ID, enabled: z.boolean() }),
      run: async ({ id, enabled }) => {
        await deps.setPipelineEnabled(id, enabled);

        return { id, enabled };
      },
    }),

    defineTool({
      name: 'duplicate_pipeline',
      label: '파이프라인 복제',
      description: '파이프라인을 복제합니다.',
      input: z.object({ id: ID }),
      run: ({ id }) => library.duplicate(id),
    }),

    defineTool({
      name: 'remove_pipeline',
      label: '파이프라인 삭제',
      description: '파이프라인을 삭제합니다. 사용자가 확인 창에서 승인해야 합니다.',
      input: z.object({ id: ID }),
      run: async ({ id }) => {
        const isRemoved = await deps.removePipeline(id);

        return isRemoved ? '삭제했습니다' : '사용자가 삭제를 취소했습니다';
      },
    }),

    defineTool({
      name: 'choose_folder',
      label: '폴더 선택 요청',
      description:
        '경로를 알 수 없을 때만 사용자에게 폴더 선택 창을 띄워 경로를 받습니다. 사용자가 말한 경로나 허용 폴더 안의 경로는 이 도구 없이 쓰세요.',
      input: z.object({ purpose: z.string().trim().min(1).max(60).describe('창 제목') }),
      run: async ({ purpose }) => {
        const folder = await chooseFolder(purpose);

        if (folder === undefined) {
          return '사용자가 폴더 선택을 취소했습니다';
        }

        pickedFolders.add(folder);

        return { folder };
      },
    }),

    defineTool({
      name: 'allow_pipeline_folders',
      label: '폴더 허용 요청',
      description: '파이프라인이 쓰는 폴더 중 허용되지 않은 폴더를 허용할지 사용자에게 묻습니다.',
      input: z.object({ id: ID }),
      run: async ({ id }) => {
        const isAllowed = await deps.allowPipelineFolders(id);

        return isAllowed ? '폴더를 허용했습니다' : '사용자가 취소했습니다';
      },
    }),

    defineTool({
      name: 'run_pipeline',
      label: '수동 실행',
      description: '사용자가 고른 파일이나 폴더로 파이프라인을 한 번 실행합니다.',
      input: z.object({ id: ID, target: z.enum(['file', 'folder']) }),
      run: async ({ id, target }) => {
        const paths = await chooseRunTargets(target);

        if (paths.length === 0) {
          return '사용자가 선택을 취소했습니다';
        }

        await runManually(library, monitoring, id, paths);

        return { queued: paths.length };
      },
    }),

    defineTool({
      name: 'list_runs',
      label: '실행 기록 확인',
      description: '최근 실행 기록을 봅니다.',
      input: z.object({
        limit: z.number().int().min(1).max(50).default(20),
        status: z.enum(['running', 'succeeded', 'failed', 'undone']).optional(),
        pipelineId: ID.optional(),
      }),
      run: async ({ limit, status, pipelineId }) =>
        monitoring.runs().history(limit, { status, pipelineId }),
    }),

    defineTool({
      name: 'run_stats',
      label: '실행 통계 확인',
      description: '최근 며칠의 실행 통계를 봅니다.',
      input: z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]) }),
      run: async ({ days }) => monitoring.runs().stats(days),
    }),

    defineTool({
      name: 'get_status',
      label: '앱 상태 확인',
      description: '허용 폴더, 등록 프로그램, 대기열, 감시 일시정지, 화면 설정을 봅니다.',
      input: z.object({}),
      run: async () => {
        const snapshot = await library.snapshot();
        const { theme, startView, execution } = snapshot.preferences;

        return {
          allowedFolders: snapshot.allowedFolders,
          missingAllowedFolders: snapshot.missingAllowedFolders,
          programs: snapshot.programs.map(({ name, path }) => ({ name, path })),
          queue: snapshot.queue.length,
          paused: snapshot.paused === true,
          preferences: { theme, startView, execution },
        };
      },
    }),

    defineTool({
      name: 'change_preferences',
      label: '화면 설정 바꾸기',
      description: '테마(system, light, dark)나 시작 화면을 바꿉니다.',
      input: z.object({
        theme: z.enum(THEME_MODES).optional(),
        startView: z.enum(START_VIEWS).optional(),
      }),
      run: async (change) => {
        await deps.changePreferences(change);

        return change;
      },
    }),

    defineTool({
      name: 'set_paused',
      label: '감시 일시정지',
      description: '모든 파이프라인의 감시를 일시정지하거나 다시 시작합니다.',
      input: z.object({ paused: z.boolean() }),
      run: async ({ paused }) => {
        await monitoring.setPaused(paused);

        return { paused };
      },
    }),
  ];
}
