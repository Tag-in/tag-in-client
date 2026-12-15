# 아키텍처

IPC 기반 2계층 + UDF(단방향 데이터 흐름). 코드를 만들거나 바꾸기 전에 읽는다.

## 2계층

| 계층 | 담당 | 하지 않는 것 |
| --- | --- | --- |
| 메인 | 상태의 원본, 파이프라인 실행, 감시, 파일 작업, 저장, 트레이, 명령 노드의 외부 프로그램 실행(`spawn`) | 화면 그리기 |
| 렌더러 (React) | 상태를 받아 그리기, 사용자 입력을 명령으로 보내기 | 파일·프로그램·저장소 접근, 상태 원본 보관 |

- 두 계층은 IPC로만 통신한다. preload는 통로일 뿐 계층이 아니며, 로직을 두지 않는다.
- 지금은 `utilityProcess`를 쓰지 않는다. 쓰게 되면 메인 계층에 속하며, 상태를 갖지 않고 결과만 메인에 돌려준다.
- IPC 보안 규칙(SC-8 ~ SC-10)은 [앱 기반](spec/app-shell.md)을 따른다.

## UDF

```
렌더러 ──명령──▶ 메인: reducer ──▶ 새 상태 ──▶ 스냅샷 ──▶ 렌더러: 그리기
                      ▲                 │
                      └─결과 액션── 부수 효과 (파일, DB, spawn)
```

- 상태의 원본은 메인에만 있다. 렌더러는 받은 상태를 고치지 않는다.
- 상태는 reducer로만 바꾼다. reducer는 순수 함수다. 입출력, 시간 읽기, 난수가 없고 인자를 변경하지 않는다. 필요한 값은 액션에 담아 받는다.
- reducer는 도메인마다 하나씩 있다. `engine/library`(파이프라인·설정·프로그램·환경 설정), `engine/queue`(대기열), `engine/monitor`(파이프라인별 문제)다.
- 감시 이벤트, 타이머, 작업 결과도 같은 액션 경로로 들어온다.
- 부수 효과는 reducer 밖에서 실행하고, 결과를 다시 액션으로 보낸다.
- 렌더러가 보내는 것은 "무엇을 하려는지"를 담은 명령이다. 상태 값을 통째로 덮어쓰라고 보내지 않는다.
- 메인은 상태가 바뀌면 스냅샷 전체를 보낸다. 부분 갱신은 만들지 않는다.
- 스냅샷에는 현재 상태(파이프라인, 대기열, 설정)만 담는다. 쌓이는 실행 기록은 필요할 때 조회한다.
- 스냅샷에는 증가하는 버전 번호를 붙인다. 렌더러는 구독을 먼저 하고 현재 상태를 조회한 뒤, 더 낮은 버전은 버린다.
- 렌더러에만 두는 상태: 입력 중인 값, 선택, 드래그, 저장 전 편집 초안.
- 렌더러는 `useSyncExternalStore`로 스냅샷을 구독한다. 상태 라이브러리는 추가하지 않는다.

대기열도 같은 흐름(액션 → reducer → 상태 → 부수 효과)을 쓰고, 실행기는 대기열이 실행하는 부수 효과다. 터미널 실행(`main/cli`)은 화면과 메인의 상태 없이 엔진을 부른다. `run`은 대기열과 감시를 직접 묶고, `preview`, `undo`, `retry`는 엔진을 직접 부른다. 명령 노드가 있는 파이프라인은 터미널에서 실행하지 않는다. 앱에서는 되돌리기와 재시도를 `monitor`가 대기열의 실행과 겹치지 않게 한 번에 하나씩 실행하고(대기열의 실행끼리는 겹칠 수 있다), 미리보기는 엔진을 바로 부른다.

## 폴더와 의존 방향

```
src/
  main/        메인 계층
    app/       Electron 진입점과 IPC 등록
    cli/       터미널 실행
    engine/    Electron에 의존하지 않는 실행 엔진
  preload/     IPC 통로
  renderer/    화면
  shared/      IPC 계약과 두 계층이 함께 쓰는 타입·순수 함수
```

| 폴더 | import 할 수 있는 것 |
| --- | --- |
| `shared` | `shared` (Node, Electron 금지) |
| `preload` | `shared`, Electron (Node 금지) |
| `renderer` | `renderer`, `shared` (Node, Electron 금지) |
| `main` | `main`, `shared` |
| `main/engine` | `main/engine`, `shared` (Electron, `main/app`, `main/cli` 금지) |

이 import 방향은 린트(`eslint.config.js`)가 막는다. 폴더 밖에서는 `index.ts`만 import하는 규칙은 린트가 막지 않는다.

## 도메인 폴더

- 도메인은 파일 하나가 아니라 폴더로 둔다. 예: `engine/path-check/`
- 타입 정의는 `types.ts`에 두고, 함수는 작은 범주별 파일로 나눈다. 타입이 없으면 `types.ts`를 만들지 않는다.
- 폴더 밖에서는 `index.ts`만 import한다. `index.ts`는 내보내기만 한다.

## 지금 있는 코드

| 폴더 | 담당 |
| --- | --- |
| `main/app` | Electron 진입점. 창, 트레이, 앱 메뉴, `app://` 화면 제공과 CSP, IPC 등록 함수와 채널별 등록(`library-ipc`, `run-ipc`, `agent-ipc`), AI의 도구(`agent-tools`), 엔진 감시자와 작업 로그를 잇는 `monitoring`, 폴더·프로그램 선택과 삭제·되돌리기·명령 승인 등의 확인 대화상자, 수동 실행, 로그인할 때 시작 |
| `shared/ipc` | IPC 채널 이름과 타입 |
| `shared/dashboard` | 대시보드 카드의 기본 배치, 크기, 순서 정리 |
| `shared/pipeline` | 파이프라인 형식, 노드 정의, 검증. 편집기, 저장, 실행이 함께 쓴다 |
| `shared/condition` | 조건 규칙의 형식과 검증 |
| `shared/pipeline/check` | 저장 전 정적 검사의 형식과 등록 틀 (6단계 계획, [저장 전 사전 방어](spec/pre-save-check.md)) |
| `shared/template` | 변수 이름, 템플릿 검증, 파일 종류 |
| `shared/expression` | 값 모델, 식 파서와 평가기, 내장 함수 (6단계 묶음 1, [식과 값](spec/expression.md)). 순수 함수만 둔다 |
| `shared/command` | 명령 인자 나누기와 변수 치환 |
| `preload` | `window.tagIn`에 기능별 함수 노출 |
| `renderer` | React 화면. 대시보드는 `features/dashboard/`, 노드 편집기는 `features/editor/`, 실행 기록은 `features/history/`, JSON 편집은 `features/json/`, 사이드바와 화면 전환은 `features/shell/`, 파이프라인 목록의 탭과 끌어다 놓기는 `features/pipeline-list.tsx`·`drop-zone.tsx`·`file-drop.ts`, AI 버튼과 대화창은 `features/agent/`, shadcn/ui 구성 요소는 `components/ui/` |
| `main/cli` | 터미널 실행. 인자를 읽고 아래 도메인을 연결한다 |
| `engine/pipeline` | 파이프라인 JSON 읽기. `shared` 검증에 운영체제의 절대 경로 검사를 더한다 |
| `engine/library` | 파이프라인 목록, 앱 설정, 환경 설정, 등록 프로그램 목록과 명령 승인. 읽기, 저장, JSON 직접 편집, reducer, 스냅샷 |
| `engine/program` | 등록할 실행 파일 검사, 해시, 셸·인터프리터 판별, 승인 해시 |
| `engine/process` | 명령 실행. 시간 제한, 자식 프로세스 종료, 출력 수집, `PATH` |
| `engine/monitor` | 켜진 파이프라인의 감시 시작·중지, 앱 전체의 대기열, 파이프라인별 상태, 실행·재시도·되돌리기의 순서, 실행 기록 조회 |
| `engine/notification` | 짧은 시간의 알림과 열기 요청 묶기 |
| `engine/path-check` | 허용 폴더 검사, 경로 비교 키 |
| `engine/safe-fs` | 파일을 바꾸는 유일한 곳. 덮어쓰기 방지, 잠금 재시도. 다른 폴더에서 파일을 바꾸는 `fs` 호출은 린트(`no-fs-write`)가 막는다 |
| `engine/template` | `${name}` 같은 변수 치환 |
| `engine/condition` | 조건 규칙의 평가 |
| `engine/actions` | 이름 변경, 이동, 복사, ZIP 압축·해제, 명령 |
| `engine/watcher` | 폴더 감시, 완료 감지, 임시·시스템 파일 제외 |
| `engine/trigger` | 감시 시작, 예약 시각 계산과 확인, 놓친 파일 처리, 결과 파일 거르기 |
| `engine/manual` | 수동 실행 대상 모으기. 폴더 펼치기, 허용 폴더 밖과 제외 파일 구분 |
| `engine/queue` | 대기열. reducer로 상태를 바꾸고 서로 다른 파일을 최대 4개까지 동시에 실행한다. 대기 항목의 저장, 재개, 취소. 실행 중 항목의 취소 |
| `engine/runner` | 조건 노드의 평가와 분기, 액션·명령 노드를 차례로 실행, 실패한 실행의 재시도, 실행 횟수 상한. 묶음 2부터 반복, 호출, `error` 포트, 안전선을 컨텍스트와 스택으로 집행 |
| `engine/variables` | 지속 변수의 읽기와 쓰기, 실행 컨텍스트의 변수 저장소 (6단계 묶음 2, [변수와 제어 흐름](spec/control-flow.md)) |
| `engine/preview` | 파일을 바꾸지 않고 예상 결과 계산 |
| `engine/undo` | 실행 하나를 단계의 역순으로 되돌리기 |
| `engine/runtime` | 실행 설정(완료 판단 시간, 한도, 제외 목록)의 현재 값. 모듈 상태 하나이며 `engine/library`가 갱신하고 감시, 실행기, `safe-fs`, ZIP이 읽는다. 값은 `preferences.json`의 `execution`이다 |
| `engine/run-log` | SQLite 작업 로그 |
| `engine/result-file` | 실행 결과 파일의 현재 위치 확인 |
| `engine/agent` | AI. 제공사 연결(OpenAI 호환, Anthropic, Tag-in 서버의 무료 AI 중계), 도구 호출 반복. → [AI](spec/agent.md) |

앱은 `monitor`가 `trigger`와 `queue`를 묶는다. 저장 위치는 모두 `userData` 아래다. 로그는 `logs.db`, 파이프라인은 `pipelines/*.json`, 허용 폴더와 켜 둔 파이프라인은 `settings.json`, 등록 프로그램과 승인은 `programs.json`, 환경 설정은 `preferences.json`, AI의 연결과 암호화한 키는 `agent.json`이다.

파일 하나는 `watcher` → `trigger` → `queue` → `runner` → `actions` → `safe-fs` 순서로 지나가고, `trigger`, `queue`, `runner`가 `run-log`에 기록한다. `preview`는 `actions`의 `plan`만 쓰고 로그를 열지 않으며, `undo`는 `run-log`를 읽어 `safe-fs`로 되돌린다.
