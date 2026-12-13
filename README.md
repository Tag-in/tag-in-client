# 로컬 파일 처리기

폴더에 들어온 파일을 노드 파이프라인으로 자동 처리하는 Windows·macOS용 로컬 앱. 개요는 [docs/overview.md](docs/overview.md), 구조는 [docs/architecture.md](docs/architecture.md).

## 개발

Node.js 24(`package.json`의 `engines`)가 필요하다. TypeScript는 Node의 타입 제거로 바로 실행하고, `tsc`는 타입 검사만 한다.

```sh
npm ci            # 의존성 설치
npm test          # node:test로 *.test.ts 실행
npm run typecheck # tsc 타입 검사
npm run lint      # ESLint
npm run format    # Prettier로 형식 적용
npm run check     # 타입 검사, 린트, 형식 검사, 테스트를 모두 실행 (CI와 같음)
```

파일을 바꾸는 `fs` API는 `src/main/engine/safe-fs.ts`(또는 `src/main/engine/safe-fs/`)에서만 쓸 수 있고, 다른 곳에서 쓰면 린트가 막는다. 규칙은 `eslint-rules/no-fs-write.js`에 있다.

린트는 주석, 중괄호 생략, 쉼표 연산자, 중첩 삼항, 한 글자 이름, `src/main/engine/`의 Electron import도 막는다. 빈 줄로 단위를 나누는 규칙과 YAML 등 린트 대상이 아닌 파일의 주석은 [CLAUDE.md](CLAUDE.md)를 직접 지킨다.

## 설정의 이유

- CI의 `pull_request` 실행은 포크 PR만 검사한다. 같은 저장소 브랜치의 PR은 `push` 실행이 이미 검사한다.
- CI는 `windows-latest`(Windows x64)와 `macos-latest`(macOS arm64)에서 돈다.
- `.gitattributes`는 Windows 체크아웃에서도 LF를 유지한다. 줄바꿈 때문에 린트·테스트 결과가 OS마다 달라지지 않게 하기 위해서다.
