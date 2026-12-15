# 로컬 파일 처리기

폴더에 들어온 파일을 노드 파이프라인으로 자동 처리하는 Windows·macOS용 로컬 앱. 개요는 [docs/overview.md](docs/overview.md), 구조는 [docs/architecture.md](docs/architecture.md).

## 현재 상태

1.0.0 기능을 모두 만들었다. 노드 편집기로 파이프라인을 만들어 켜면 폴더를 감시해 처리하고, 실행 기록 화면에서 취소·재시도·되돌리기를 한다. 파일을 골라 수동으로 실행할 수도 있다. 창을 닫아도 트레이(macOS는 메뉴 막대)에 남아 감시하고, 설정에서 로그인할 때 자동으로 시작하게 할 수 있다.

지원하는 노드는 감시(`watch`), 직접 실행(`manual`), 조건(`condition`), 여러 갈래(`switch`), 중복 확인(`duplicate`), 값 추출(`extract`), 이름 바꾸기(`replaceName`), 확장자 바로잡기(`fixExtension`), 수정일 바꾸기(`setDate`), 인코딩 변환(`convertEncoding`), 이미지 변환(`imageConvert`), 이미지 크기(`imageResize`), 사진 정보 지우기(`stripMetadata`), 알림(`notify`), 열기(`open`), 목록에 기록(`appendRecord`), 이름 변경(`rename`), 이동(`move`), 복사(`copy`), 압축(`zip`), 해제(`unzip`), 휴지통(`trash`), 명령(`command`)이다.

macOS는 설치 파일로 [실기 점검](docs/plan/stage-5-checklist.md)을 했다. Windows는 자동 테스트만 통과했고 실제 PC에서는 아직 확인하지 않았다.

## 설치

[Releases](https://github.com/Tag-in/tag-in-client/releases)에서 내려받는다.

| OS | 지원 | 파일 |
| --- | --- | --- |
| macOS | 13(Ventura) 이상, Apple Silicon | `Tag-in-1.0.0-arm64.dmg` |
| Windows | 10 이상, x64 | `Tag-in.Setup.1.0.0.exe` |

설치 파일에는 정식 코드 서명이 없어 처음 실행할 때 OS가 경고한다.

- **macOS:** DMG를 열어 Tag-in을 응용 프로그램 폴더로 옮기고 실행한다. 확인할 수 없는 앱이라는 창이 뜨면 닫은 뒤, 시스템 설정 → 개인정보 보호 및 보안에서 "그래도 열기"를 누른다.
- **Windows:** 설치 파일을 실행해 SmartScreen 경고가 뜨면 "추가 정보 → 실행"을 누른다.

처음에는 새로 만든 테스트 폴더에서 써 본다. 앱은 설정에서 허용한 폴더의 파일만 다룬다.

## 실행

`npm start`는 화면을 빌드하고 앱을 띄운다. 처음 실행할 때 Electron 실행 파일을 내려받는다. 설정에서 허용 폴더를 등록하고, 파이프라인을 만들어 켠다. 처음에는 테스트용 폴더에서 써 본다.

테스트와 진단에는 터미널 실행을 쓸 수 있다. 파이프라인 JSON([형식과 예시](docs/spec/pipeline.md))을 지정한다.

```sh
node src/main/cli/main.ts pipeline.json --allow ~/inbox --allow ~/sorted --db ~/tag-in.db
```

- `--allow`: 파이프라인이 다룰 수 있는 폴더. 감시 폴더와 대상 폴더를 모두 지정한다. 파이프라인 파일이 스스로 권한을 주지 못하게 JSON이 아니라 인자로 받는다.
- `--db`: 작업 로그(SQLite) 파일. 감시 폴더 바로 안에는 둘 수 없다. 같은 로그를 쓰는 두 번째 실행은 거부된다.
- 처음 실행할 때 이미 있던 파일은 처리하지 않는다. 이후에는 꺼진 동안 들어온 파일도 시작할 때 처리한다.
- 실패한 파일은 자동으로 다시 실행하지 않는다. 원인은 화면에 출력하고 작업 로그에 남긴다. 이어서 하려면 [재시도](#재시도)를 쓴다.
- Ctrl+C를 누르면 처리 중인 파일을 마치고 종료한다. 대기 중인 파일은 다음 실행에서 처리한다. 한 번 더 누르면 바로 종료한다.
- 대기 중인 파일은 작업 로그에 저장한다. 다음 실행은 저장 당시의 파이프라인으로 들어온 순서대로 처리하며, 그사이 사라진 파일은 알리고 지운다.
- 10분에 1,000회를 넘으면 감시를 끄고 종료 코드 1로 끝낸다.

## 미리보기

`preview`는 파일을 바꾸지 않고 단계별 예상 결과를 보여 준다.

```sh
node src/main/cli/main.ts preview pipeline.json --allow ~/inbox --allow ~/sorted
```

- 파일을 뒤에 지정하면 그 파일만, 지정하지 않으면 감시 폴더 바로 안의 파일 전체를 본다. 임시·시스템·빈 파일은 뺀다.
- 작업 로그를 열지 않으므로 `--db`가 없고 감시 중에도 실행할 수 있다. 이미 처리했거나 앱이 만든 파일도 목록에 나온다.
- 이름순으로 계산한다. 실제 실행은 감지가 끝난 순서라서 이름이 겹치는 파일들의 번호가 서로 바뀔 수 있다.
- 실패가 예상되는 파일이 있으면 종료 코드 1로 끝낸다.

## 되돌리기

터미널 명령은 감시를 끈 상태에서 실행한다. `history`는 최근 실행 20개를 보여 주고, `undo`는 실행 번호 하나를 되돌린다.

```sh
node src/main/cli/main.ts history --db ~/tag-in.db
node src/main/cli/main.ts undo 12 --allow ~/inbox --allow ~/sorted --db ~/tag-in.db
```

- 이동·이름 변경은 원위치하고, 복사본과 만든 ZIP·해제 폴더는 휴지통으로 보낸다. 원래 자리에 다른 파일이 있으면 번호를 붙인다.
- 휴지통 노드로 버린 파일은 직접 복원한 뒤 다시 되돌린다.
- 결과 파일이 없거나 바뀌었으면 거기서 멈추고 종료 코드 1로 끝낸다. 다시 실행하면 남은 단계부터 한다.
- 되돌린 파일은 감시가 다시 처리하지 않는다.
- 네트워크 드라이브처럼 휴지통이 없는 곳의 동작은 확인하지 않았다.

## 재시도

감시를 끈 상태에서 실행한다. `retry`는 실패한 실행 하나를 실패한 단계부터 이어서 한다. 실행 번호는 `history`에서 확인한다.

```sh
node src/main/cli/main.ts retry 12 pipeline.json --allow ~/inbox --allow ~/sorted --db ~/tag-in.db
```

- 지금의 파이프라인 파일을 쓰므로, 잘못 적은 폴더를 고친 뒤 재시도할 수 있다. 끝난 단계의 노드 ID나 종류가 바뀌었으면 거부한다.
- 끝난 단계는 다시 실행하지 않고 같은 실행 번호에 기록한다. `undo` 한 번으로 처음 위치까지 되돌린다.
- 성공했거나 되돌렸거나 일부만 되돌린 실행은 재시도하지 않는다. 앞 단계가 남긴 파일이 없거나 바뀌었으면 멈춘다.
- 첫 단계에서 실패한 실행은 비교할 기록이 없어 같은 경로에 지금 있는 파일을 처리한다.
- 복사 중에 꺼진 실행을 재시도하면 덜 복사된 파일이 남고 번호 붙은 복사본이 생긴다.

## 개발

Node.js 24(`package.json`의 `engines`)가 필요하다. TypeScript는 Node의 타입 제거로 바로 실행하고(Electron 메인 포함), `tsc`는 타입 검사만 한다. preload와 화면만 Vite로 `dist/`에 빌드한다.

```sh
npm ci            # 의존성 설치
npm test          # node:test로 *.test.ts 실행
npm run smoke     # 빌드 후 실제 Electron으로 창, IPC 거부, node:sqlite 확인
npm run typecheck # tsc 타입 검사
npm run lint      # ESLint
npm run format    # Prettier로 형식 적용
npm run dist      # 지금 OS의 설치 파일을 out/에 빌드
npm run check     # 타입 검사, 린트, 형식 검사, 테스트, smoke를 모두 실행
```

파일을 바꾸는 `fs` API는 `src/main/engine/safe-fs/`에서만 쓸 수 있고, 다른 곳에서 쓰면 린트가 막는다. 규칙은 `eslint-rules/no-fs-write.js`에 있다.

린트는 주석, 중괄호 생략, 쉼표 연산자, 중첩 삼항, 한 글자 이름, `src/main/engine/`의 Electron import도 막는다. 빈 줄로 단위를 나누는 규칙과 YAML 등 린트 대상이 아닌 파일의 주석은 [AGENTS.md](AGENTS.md)를 직접 지킨다.

## 설정의 이유

- 화면은 `file://` 대신 `app://tag-in/`으로 불러온다. CSP `'self'`와 IPC 발신자 확인의 기준 주소가 분명해진다.
- preload는 `sandbox: true`에서 CommonJS여야 하므로 Vite로 묶는다. `smoke/raw-preload.cjs`는 잘못된 인자를 보내 보는 검사 전용이다.
- smoke는 `test/` 밖에 둔다. `node --test`가 `test/` 안의 모든 파일을 테스트로 실행하기 때문이다.
- 화면 빌드의 `MODULE_LEVEL_DIRECTIVE` 경고(`radix-ui`의 `"use client"`)는 서버 렌더링용 지시어라 숨긴다.
- CI는 `v*` 태그 push와 `main` 대상 포크 PR에서만 돈다. `main` push와 같은 저장소 브랜치의 PR에서는 돌지 않으므로 병합 전에 로컬에서 `npm run check`를 실행한다. Windows 확인은 릴리스 태그 단계에서 한다.
- 설치 파일 패키징은 `v*` 태그 push에서 검사가 통과한 뒤에만 한다.
- CI는 `windows-latest`(Windows x64)와 `macos-latest`(macOS arm64)에서 돈다.
- `.gitattributes`는 Windows 체크아웃에서도 LF를 유지한다. 줄바꿈 때문에 린트·테스트 결과가 OS마다 달라지지 않게 하기 위해서다.
