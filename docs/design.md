# 디자인 안내

화면이나 컴포넌트를 만들거나 바꿀 때 읽는다. 화면별 기능은 [앱 기반](spec/app-shell.md)과 각 기능 문서를 따른다.


- 레퍼런스는 [Studio Admin](https://studio-admin.arhamkhnz.com/dashboard/default)([저장소](https://github.com/arhamkhnz/next-shadcn-admin-dashboard), MIT) 하나다. 셸, 색, 간격, 카드는 이 레퍼런스를 따르고, 아래 규칙과 다르면 레퍼런스가 우선이다.
- 무채색 바탕에 색은 상태 표시에만 쓴다.
- 라이트·다크를 모두 지원한다. 기본은 OS 설정(시스템)이다. 상단 바의 테마 버튼이 시스템, 밝게, 어둡게를 순서대로 바꾸고, 설정 화면에서도 고른다.
- UI 기반은 Tailwind CSS 4 + shadcn/ui.

## 화면 배치

- 왼쪽에 그룹 제목(개요, 작업, 관리)이 있는 접을 수 있는 사이드바를 둔다. 맨 위에 앱 이름과 "새 파이프라인", 그 아래에 대시보드, 파이프라인, 실행 기록, 설정을 두고, 맨 아래에 감시 상태와 일시정지를 둔다. 접으면 아이콘만 남는다.
- 본문 위의 상단 바에는 사이드바 버튼, 검색(Ctrl/Cmd+J), 테마 버튼을 둔다.
- 대시보드는 지표 카드, 차트 카드, 목록 카드의 그리드다. 카드는 사용자가 옮기고 크기를 바꾸고 숨길 수 있다. 파이프라인은 카드 그리드다. 실행 기록은 날짜별로 묶은 표이고, 설정은 위쪽 탭(일반, 폴더와 프로그램, AI 도우미, 데이터와 정보)과 카드다.
- AI 도우미는 모든 화면 우측 하단의 둥근 버튼과 상단 바의 "AI 도우미" 버튼으로 여는 떠 있는 카드다. 대화창에는 탭을 두지 않는다. 설정의 "AI 도우미" 탭에는 API 키와 모델만 두고, 키가 없을 때 쓰는 기본 무료 AI는 고르거나 안내하지 않는다. 도구 실행은 "도구 N개 사용"으로 묶어 펼치면 단계별 상태(실행 중 `info`, 완료 `success`, 실패 `destructive`)를 아이콘과 글자로 보여 준다.
- 공통 컴포넌트는 [`src/renderer/components`](../src/renderer/components)의 shadcn/ui 형태(`new-york` 스타일, 아이콘은 lucide)를 쓴다. `ui/`에는 `badge`, `button`, `card`, `chart`, `collapsible`, `command`, `dialog`, `dropdown-menu`, `empty`, `input`, `kbd`, `select`, `separator`, `sidebar`, `switch`, `table`, `textarea`, `tooltip`이 있고, 그 밖에 `path-text`(긴 경로), `argument-list`(명령 인자 목록), `page-header`가 있다. 없는 컴포넌트는 shadcn/ui에서 가져와 같은 폴더에 둔다.
- 레퍼런스에서 옮긴 코드의 라이선스는 [제삼자 고지](third-party.md)에 적는다.

## 작업 순서: 21st 예제를 먼저 본다

1. **검색:** 21st MCP `find`로 화면, 섹션, 컴포넌트를 하나씩 검색한다. 이름만 보고 고르지 말고 미리보기를 열어 최소 3개를 비교한다.
2. **선택:** 새 화면이나 큰 개편은 `show`로 후보 2~3개를 보여 주고 사용자가 고르게 한다. 작은 컴포넌트는 AI가 고른다.
3. **적용:** 구조와 동작만 가져온다. 색, 글꼴, 간격은 이 문서의 토큰으로 바꾸고, 이미 있는 컴포넌트가 있으면 그것을 쓴다.
4. **검사:** 바꾼 UI 파일을 `check`로 검사하고, 라이트·다크 화면을 모두 확인한다.
5. **기록:** 완료 보고와 PR에 참고한 예제의 이름과 링크를 남긴다.

맞는 예제가 없으면 그렇다고 알리고 기존 화면의 패턴으로 만든다.

**사용량**
- 검색과 테마 코드는 무료다. 컴포넌트 코드는 하루 무료 횟수가 정해져 있으므로 실제로 쓸 것만 `find(id)`로 가져온다.
- `create`(AI 생성)는 크레딧을 쓰므로 먼저 사용자에게 묻는다.
- 예제가 새 패키지를 요구하면 그대로 설치하지 말고 필요한지 먼저 확인한다.

### 화면별 검색어

| 화면 | 시작 검색어 | 꼭 보여야 할 것 |
| --- | --- | --- |
| 파이프라인 목록 | `automation list with toggle` | 켜짐 상태, 최근 실행 결과, 설정이 필요한 파이프라인 |
| 노드 편집기 | `node workflow editor canvas` | 노드 목록, 캔버스, 옵션 패널, 연결할 수 없는 이유 |
| 실행 기록 | `activity log table with status` | 대기열, 진행률, 실패한 단계와 원인, 되돌리기·재시도 |
| 설정 | `settings page with sidebar` | 허용 폴더, 등록 프로그램, 권한 문제 |


값은 [`src/renderer/styles.css`](../src/renderer/styles.css)가 기준이다.

- 레퍼런스의 neutral 테마를 쓴다. 주 색(`primary`)은 라이트에서 검정(`oklch(0.205 0 0)`), 다크에서 밝은 회색(`oklch(0.922 0 0)`)이다.
- 색은 `:root`의 CSS 변수로 정의하고(`.dark`에서 덮어씀) `@theme inline`으로 Tailwind 색(`bg-primary` 등)에 연결한다. 변수는 `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`(각각 `-foreground` 짝 포함), `border`, `input`, `ring`, `chart-1`~`chart-3`, `sidebar`와 그 짝이다. 모서리는 `--radius: 0.625rem`에서 `sm`~`4xl`을 계산한다.
- `success`, `warning`, `info`, `destructive`만 유채색이다.

| 토큰 | 라이트 | 다크 |
| --- | --- | --- |
| `success` | `#047857` | `#34d399` |
| `warning` | `#92400e` | `#fbbf24` |
| `info` | `#0e7490` | `#22d3ee` |
| `destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` |

- 차트 색(`chart-1`~`chart-3`)은 회색 계열이다. 차트는 `chart-2` 한 가지로 그린다.

**사용 규칙**
- 컴포넌트에 색상 코드나 `purple-500` 같은 팔레트 색을 직접 쓰지 않고 토큰만 쓴다.
- `primary`는 화면의 주 동작 하나와 켜진 스위치, `accent`는 마우스를 올리거나 키보드로 이동한 메뉴·목록 항목에 쓴다. 사이드바는 `sidebar-accent`를 쓴다.
- 글자 대비는 4.5:1, 입력란 테두리와 의미 있는 아이콘은 3:1 이상을 지킨다.
- 사용자가 색을 바꿀 수 없으므로 화면에 대비 경고는 없다. 대신 `test/theme-contrast.test.ts`가 라이트·다크 토큰의 글자 짝(`foreground`와 `background` 등)이 4.5:1 이상인지 검사한다. 색 토큰을 바꾸거나 글자 짝을 새로 쓰면 이 테스트의 `TEXT_PAIRS`도 맞춘다.

### 상태 표시

색만으로 구분하지 않고 항상 아이콘과 글자를 함께 쓴다.

| 상태 | 토큰 |
| --- | --- |
| 대기, 꺼짐, 변경 없음, 되돌림 | `muted-foreground` |
| 실행 중 | `info` |
| 성공, 켜짐 | `success` |
| 설정 필요, 승인 필요 | `warning` |
| 실패 | `destructive` |

취소한 실행은 별도 상태 없이 "실패"에 원인 "사용자가 취소했습니다"로 남는다.

노드 종류(트리거·조건·액션·명령)는 아이콘과 이름으로 구분한다. 색은 선택과 실행 상태에만 쓴다.


- 본문은 Geist(한글은 Pretendard로 이어지고, 그다음은 Apple SD Gothic Neo, Malgun Gothic), 경로·인자·로그는 Geist Mono(`font-mono`)다. 모두 `@fontsource-variable`과 `pretendard` 패키지로 앱에 포함한다.
- 본문은 `text-sm`(14px)이다. 화면 제목은 `text-xl font-semibold`, 카드 제목은 `text-base font-medium`, 경로·인자는 `font-mono text-xs`다. 굵기, 크기, 간격은 shadcn 컴포넌트와 Tailwind의 기본값을 쓴다.
- 긴 경로는 폴더 부분을 줄이고 파일 이름이 보이게 하고(`path-text`), 마우스를 올리면 전체 경로를 보여 준다.

## 동작

- 모든 기능을 키보드로 쓸 수 있고 초점이 보인다. 노드 추가·연결·삭제도 마우스 없이 할 수 있어야 한다.
- 단축키는 Windows에서 Ctrl, macOS에서 Cmd를 쓰고, 화면에도 실행 중인 OS에 맞게 표시한다.
- 모든 화면에 빈 상태, 로딩, 오류 상태를 만든다. 오류에는 원인과 다음에 할 일을 적는다.
- 움직임은 상태 변화를 알릴 때만 200ms 이하로 쓰고 `prefers-reduced-motion`을 따른다(Tailwind의 `motion-safe:`와 `motion-reduce:`, 스크립트는 `lib/motion.ts`).
- 파일을 바꾸는 동작은 버튼에 결과를 적는다. "확인" 대신 "파일 12개 이동".
- 명령 승인 화면에는 프로그램 경로와 최종 인자 목록을 줄이지 않고 모두 보여 준다.

## 앱 제약

- 외부 콘텐츠를 불러오지 않는다(SC-10). 글꼴, 아이콘, 이미지는 앱에 포함하고, 예제 코드의 CDN 주소와 원격 이미지는 지운다.
- 예제의 `next/*` 코드는 쓸 수 없으므로 일반 React로 바꾼다.
- 스타일을 실행 중에 넣는 라이브러리는 CSP에서 동작하는지 먼저 확인한다.
- `<style>`을 넣는 컴포넌트에는 `renderer/lib/nonce.ts`의 `cspNonce`를 넘긴다. `Select`의 `Viewport`와 `chart`의 `<style>`(차트 색)이 해당한다. 모달과 메뉴의 스크롤 잠금은 넘기지 않아도 적용된다.
- 창이 좁아져도 쓸 수 있어야 한다. 폭이 부족하면 노드 편집기의 옵션 패널부터 접는다.
