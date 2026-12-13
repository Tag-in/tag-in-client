# 디자인 안내

화면이나 컴포넌트를 만들거나 바꿀 때 읽는다. 화면별 기능은 [앱 기반](spec/app-shell.md)과 각 기능 문서를 따른다.

## 방향

- **Pantheon Cyberpunk Noir**: 검정에 가까운 바탕, 보라 주색, 청록 보조색.
- 장식보다 정보가 먼저인 촘촘한 데스크톱 도구로 만든다. 네온 느낌은 색으로만 내고 글로우, 그라데이션, 글리치 효과는 쓰지 않는다.
- 라이트·다크를 모두 지원하고 OS 설정을 따른다.
- UI 기반은 Tailwind CSS 4 + shadcn/ui.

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

## 색

전역 CSS가 생기기 전까지 아래 값이 기준이다. 생긴 뒤에는 CSS 파일이 기준이고, 값을 바꾸면 이 블록을 지우고 그 파일을 가리킨다.

```css
:root {
  color-scheme: light dark;
  --radius: 0.75rem;

  --background: #fbf9fd;
  --foreground: #191221;
  --card: #ffffff;
  --card-foreground: #191221;
  --popover: #ffffff;
  --popover-foreground: #191221;
  --primary: #8d19db;
  --primary-foreground: #ffffff;
  --secondary: #f3eafe;
  --secondary-foreground: #281f34;
  --muted: #f3f0f8;
  --muted-foreground: #675f71;
  --accent: #cffafe;
  --accent-foreground: #164e63;
  --destructive: #cc2827;
  --destructive-foreground: #ffffff;
  --success: #047857;
  --warning: #92400e;
  --info: #0e7490;
  --border: #e3dfea;
  --input: #8a8295;
  --ring: #8d19db;
}

@media (prefers-color-scheme: dark) {
  :root {
    --background: #050508;
    --foreground: #f4f4f5;
    --card: #0d0d12;
    --card-foreground: #f4f4f5;
    --popover: #0d0d12;
    --popover-foreground: #f4f4f5;
    --primary: #a855f7;
    --primary-foreground: #050508;
    --secondary: #1e1b4b;
    --secondary-foreground: #e0e7ff;
    --muted: #18181b;
    --muted-foreground: #a1a1aa;
    --accent: #06b6d4;
    --accent-foreground: #083344;
    --destructive: #ef4444;
    --destructive-foreground: #050508;
    --success: #10b981;
    --warning: #f59e0b;
    --info: #06b6d4;
    --border: #27272a;
    --input: #71717a;
    --ring: #a855f7;
  }
}
```

**출처**
- 다크: 21st [Pantheon Cyberpunk Noir](https://21st.dev/community/themes/pantheon-cyberpunk-noir-1789320790276) (sh20raj)의 `.dark` 값. 이 테마에는 라이트 색이 없다(`:root`도 어두운 색).
- 라이트: 21st [Accessible Violet](https://21st.dev/community/themes/accessible-violet-1791645458274) (dhxwhy)의 라이트 값. Noir와 보라 색상각이 거의 같고 글꼴도 Geist로 같다. `accent`는 Noir의 청록을 밝게 바꿔 넣었다.

**원본과 다르게 바꾼 값**
- 다크의 `primary-foreground`, `destructive-foreground`: 흰 글자는 대비가 3.96:1, 3.76:1이라 검정 계열로 바꿨다.
- 두 모드의 `input`: 입력란 테두리가 바탕과 3:1 이상 구분되도록 조정했다.
- `success`, `warning`, `info`: 상태 표시용으로 추가했다.

**사용 규칙**
- 컴포넌트에 색상 코드나 `purple-500` 같은 팔레트 색을 직접 쓰지 않고 토큰만 쓴다.
- `primary`는 화면의 주 동작 하나와 선택된 항목, `accent`는 마우스를 올리거나 키보드로 이동한 항목에 쓴다.
- 글자 대비는 4.5:1, 입력란 테두리와 의미 있는 아이콘은 3:1 이상을 지킨다. 다크에서 `muted` 바탕 위의 작은 `primary` 글자는 4.48:1이므로 쓰지 않는다.

### 상태 표시

색만으로 구분하지 않고 항상 아이콘과 글자를 함께 쓴다.

| 상태 | 토큰 |
| --- | --- |
| 대기, 취소 | `muted-foreground` |
| 실행 중 | `info` |
| 성공 | `success` |
| 설정 필요, 승인 필요 | `warning` |
| 실패 | `destructive` |

노드 종류(트리거·조건·액션·명령)는 아이콘과 이름으로 구분한다. 색은 선택과 실행 상태에만 쓴다.

## 글꼴과 간격

- 본문은 Geist, 경로·인자·로그는 Geist Mono. Geist에는 한글이 없으므로 한글은 OS 글꼴로 이어지게 한다.
  `"Geist", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`
- 본문 14px, 보조 글자 12px, 화면 제목 20px. 12px보다 작게 쓰지 않는다.
- 간격은 4px 단위. 목록과 표의 행 높이는 36px을 기본으로 한다.
- 긴 경로는 가운데를 줄여 파일 이름이 보이게 하고, 전체 경로를 확인하고 복사할 수 있게 한다.

## 동작

- 모든 기능을 키보드로 쓸 수 있고 초점이 보인다. 노드 추가·연결·삭제도 마우스 없이 할 수 있어야 한다.
- 단축키는 Windows에서 Ctrl, macOS에서 Cmd를 쓰고, 화면에도 실행 중인 OS에 맞게 표시한다.
- 모든 화면에 빈 상태, 로딩, 오류 상태를 만든다. 오류에는 원인과 다음에 할 일을 적는다.
- 움직임은 상태 변화를 알릴 때만 200ms 이하로 쓰고 `prefers-reduced-motion`을 따른다.
- 파일을 바꾸는 동작은 버튼에 결과를 적는다. "확인" 대신 "파일 12개 이동".
- 명령 승인 화면에는 프로그램 경로와 최종 인자 목록을 줄이지 않고 모두 보여 준다.

## 앱 제약

- 외부 콘텐츠를 불러오지 않는다(SC-10). 글꼴, 아이콘, 이미지는 앱에 포함하고, 예제 코드의 CDN 주소와 원격 이미지는 지운다.
- 예제의 `next/*` 코드는 쓸 수 없으므로 일반 React로 바꾼다.
- 스타일을 실행 중에 넣는 라이브러리는 CSP에서 동작하는지 먼저 확인한다.
- 창이 좁아져도 쓸 수 있어야 한다. 폭이 부족하면 노드 편집기의 옵션 패널부터 접는다.
