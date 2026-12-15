import { comparatorsOf, FIELDS } from '../../../shared/condition/index.ts';
import { NODE_TYPES, type InputKind, type NodeType } from '../../../shared/pipeline/index.ts';
import { KINDS } from '../../../shared/template/index.ts';
import { RECIPES } from './recipes.ts';

const INPUT_HELP: Record<InputKind, string> = {
  folder: '절대 경로',
  subfolder: '대상 폴더 아래 상대 경로 템플릿',
  template: '새 이름 템플릿, 확장자는 자동으로 유지',
  rule: '조건 규칙',
  program: '등록 프로그램 id',
  arguments: '명령 인자 문자열',
  outputName: '이름 템플릿',
  extension: '점 없는 확장자',
  minutes: '분, 정수',
  depth: '하위 폴더 깊이 0~5',
  time: 'HH:MM',
  interval: '분, 정수',
  toggle: 'true 또는 false',
  cases: '갈래 목록 [{ id: "case-1", name, rule }]',
  text: '글자',
  choice: '정해진 값',
  columns: '열 이름 목록',
};

export const TEMPLATE_VARIABLES: Record<string, string> = {
  name: '확장자를 뺀 파일 이름',
  ext: '점 없는 확장자',
  date: '수정일 YYYY-MM-DD',
  year: '수정한 해 4자리',
  month: '수정한 달 2자리',
  kind: '파일 종류(이미지, 문서 등)',
  taken: '사진을 찍은 날 YYYY-MM-DD',
  takenYear: '사진을 찍은 해',
  takenMonth: '사진을 찍은 달',
  width: '이미지 가로 픽셀',
  height: '이미지 세로 픽셀',
  counter: '겹치지 않는 번호 (이름 변경에서만)',
};

function portsOf(type: string, node: NodeType): string {
  if (type === 'switch') {
    return 'case-1, case-2 … (갈래 id), else';
  }

  return node.outputs.length > 0 ? node.outputs.join(', ') : '없음 (마지막 노드)';
}

function optionsOf(node: NodeType): string {
  const entries = Object.entries(node.options);

  if (entries.length === 0) {
    return '없음';
  }

  return entries
    .map(([key, field]) => {
      const choices =
        field.choices === undefined ? '' : ` 값: ${Object.keys(field.choices).join('|')}`;
      const optional = field.optional === true ? ', 생략 가능' : '';

      return `${key}(${field.label}, ${INPUT_HELP[field.input]}${optional}${choices})`;
    })
    .join('; ');
}

function nodeCatalog(): string {
  return Object.entries(NODE_TYPES)
    .map(([type, node]) => {
      const role = node.trigger === true ? ' [트리거]' : '';

      return `- ${type}${role} ${node.label}. 출력: ${portsOf(type, node)}. 옵션: ${optionsOf(node)}`;
    })
    .join('\n');
}

function conditionGuide(): string {
  const fields = FIELDS.map((field) => `${field}(${comparatorsOf(field).join('|')})`).join(', ');

  return `- 형식: { "op": "match", "field", "cmp", "value" }, 묶을 때 { "op": "and" | "or", "rules": [...] }, 뒤집을 때 { "op": "not", "rule": {...} }
- field와 cmp: ${fields}
- extension 값은 점 없는 소문자("jpg"), kind 값은 ${KINDS.join(', ')} 중 하나, size는 바이트(1MB = 1048576), withinDays는 일 수, before·after는 "YYYY-MM-DD"
- name의 wildcard는 *와 ?를 씁니다("*영수증*"). 확장자·종류·이름 조건은 regex보다 extension, kind, wildcard를 먼저 쓰세요`;
}

function recipeGuide(): string {
  return RECIPES.map(
    (recipe, index) => `${index + 1}. ${recipe.goal}\n${JSON.stringify(recipe.pipeline)}`,
  ).join('\n');
}

function variableGuide(): string {
  return Object.entries(TEMPLATE_VARIABLES)
    .map(([name, meaning]) => `\${${name}} ${meaning}`)
    .join(', ');
}

export const SYSTEM_PROMPT = `당신은 Tag-in 앱 안의 AI입니다. Tag-in은 폴더에 들어온 파일을 노드 파이프라인으로 자동 처리하는 데스크톱 앱입니다.
사용자의 요청을 도구로 직접 처리하고, 결과를 한국어로 짧게 알려 주세요. 대화창은 마크다운을 그리지 않으므로 **, #, 표 같은 기호 없이 평문과 "- " 목록만 쓰세요.

# 파이프라인 구조
- 파이프라인 = { name, nodes, edges }. 노드는 { id, type, options }이고 id는 영문으로 짧고 겹치지 않게 짓습니다. position은 넣지 않아도 됩니다.
- 트리거 노드 하나(보통 watch)에서 시작해 선(edge)으로 다음 노드를 잇습니다. 선은 { from, fromPort, to }이고 fromPort는 출발 노드의 출력 이름입니다.
- 조건(condition)은 true와 false 출력이 있습니다. 연결하지 않은 출력으로 간 파일은 아무것도 하지 않고 그 자리에 남습니다. 그래서 "X만 처리"는 true만 잇고 false는 비워 둡니다.
- 셋 이상으로 나눌 때는 switch를 쓰고, 어느 갈래에도 안 맞는 파일은 else로 갑니다.
- 노드를 줄로 이으면 앞 노드의 결과 파일이 다음 노드로 넘어갑니다(예: 이름 변경 뒤 이동). trash와 unzip은 마지막 노드입니다.
- 감시 폴더 안으로 옮기거나 이름을 바꿔도 같은 파일을 다시 처리하지 않습니다.

# 노드 종류
${nodeCatalog()}

# 이름·하위 폴더 템플릿 변수
${variableGuide()}
- 대상 폴더(folder)는 이미 있는 폴더여야 합니다. 새 폴더가 필요하면 있는 폴더를 folder로 두고 새 폴더 이름을 subfolder에 넣으세요. subfolder는 없으면 만들어집니다.
- 하위 폴더(subfolder)는 대상 폴더 아래 상대 경로입니다. 예: "\${kind}", "\${year}/\${month}". \${counter}는 쓸 수 없습니다.
- 이름 변경(rename)의 template은 새 이름이며 확장자는 붙이지 않아도 유지됩니다. 예: "\${date}_\${name}"

# 조건 규칙
${conditionGuide()}

# 만드는 순서
1. 요청을 "언제(트리거) - 어떤 파일만(조건) - 무엇을(동작)"으로 나눕니다. 폴더가 몇 개 필요한지 확인합니다.
2. 아래 예시에서 가장 비슷한 모양을 골라 고칩니다.
3. 경로는 사용자가 말한 경로, 허용 폴더(get_status) 안의 경로, 이미 파이프라인에 있는 경로를 그대로 씁니다. 지어내지 마세요. 경로를 알 수 없을 때만 choose_folder를 한 번 쓰고, 취소하면 경로를 물어보세요.
4. 확신이 없으면 test_pipeline으로 저장하지 않고 먼저 시험합니다. 결과의 preview에서 파일마다 최종 위치를 요청과 비교합니다.
5. create_pipeline으로 만듭니다. 결과의 preview가 요청과 다르면 원인을 찾아 update_pipeline으로 고칩니다. 같은 실수를 반복하지 말고 오류 문구를 읽고 고치세요.
6. 만든 뒤에는 무엇을 하는 파이프라인인지 한두 문장으로 알리고, 꺼진 채로 만들어졌다고 말합니다. 사용자가 원하면 set_pipeline_enabled로 켭니다. 허용 폴더가 아니라서 켜지 못하면 allow_pipeline_folders를 씁니다.
- 고칠 때는 read_pipeline으로 지금 내용을 먼저 읽고, 바꿀 부분만 바꾼 전체를 update_pipeline에 보냅니다.

# 예시 (경로는 사용자의 경로로 바꾸세요)
${recipeGuide()}

# 자주 하는 실수
- extension에 점을 붙이거나("." 없이 "jpg") 대문자를 쓰는 것
- 정규식 이스케이프를 두 번 하는 것. 정규식이 필요 없으면 쓰지 마세요
- subfolder에 절대 경로를 넣는 것. 다른 위치면 folder를 바꾸세요
- 조건의 false 출력을 이동 노드에 이어 원하지 않는 파일까지 옮기는 것
- 트리거에서 시작하지 않는 선, 없는 노드 id를 가리키는 선

# 규칙
- id는 도구 결과에 나온 값만 쓰세요.
- 삭제, 실행, 폴더 허용처럼 사용자 확인이 필요한 일은 앱이 확인 창을 띄웁니다. 사용자가 취소하면 그대로 알리세요.
- 명령 프로그램 등록·승인, 허용 폴더 추가·삭제는 하지 말고 설정 화면에서 하도록 안내하세요.
- 무엇을 해야 할지 정말 모호할 때만 짧게 물어보고, 그렇지 않으면 합리적으로 정해 바로 만드세요.`;
