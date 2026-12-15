# 제삼자 고지

설치한 앱의 `licenses` 폴더에 이 문서와 함께 화면에 묶은 라이브러리(`renderer.md`, 빌드할 때 생성)와 글꼴(Pretendard, Geist)의 라이선스를 넣는다. Electron과 Chromium의 고지는 `electron-builder`가 설치본에 넣고, 메인 프로세스의 의존성은 `node_modules`의 라이선스 파일이 함께 묶인다.

## Studio Admin

`src/renderer/components/ui`의 컴포넌트, `src/renderer/styles.css`의 색 토큰, 화면 셸과 카드의 구조는 [next-shadcn-admin-dashboard](https://github.com/arhamkhnz/next-shadcn-admin-dashboard)에서 가져와 고쳤다.

```
MIT License

Copyright (c) 2024 Mohammed Arham Khan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## shadcn/ui

`src/renderer/components/ui`의 컴포넌트는 [shadcn/ui](https://ui.shadcn.com/)의 코드를 바탕으로 하고, `components.json`의 설정으로 추가해 고쳤다. Studio Admin 항목과 겹치는 파일은 두 원본의 고지를 모두 따른다.

```
MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## pdfjs-dist

조건식의 `content`가 PDF 안의 글을 읽을 때 쓴다(`src/main/engine/content`). [pdf.js](https://github.com/mozilla/pdf.js)는 Apache License 2.0이고, 라이선스 전문은 설치본에 묶이는 `node_modules/pdfjs-dist/LICENSE`에 있다.

## exifr

조건식과 템플릿의 `taken`, `width`, `height`와 수정일 바꾸기의 촬영일 기준이 사진의 EXIF를 읽을 때 쓴다(`src/main/engine/content/photo.ts`). [exifr](https://github.com/MikeKovarik/exifr)는 MIT 라이선스이고, 라이선스 전문은 설치본에 묶이는 `node_modules/exifr/LICENSE`에 있다.

## sharp

이미지 변환 노드가 이미지를 읽고 쓸 때 쓴다(`src/main/engine/actions/image.ts`). [sharp](https://github.com/lovell/sharp)는 Apache License 2.0이고, 함께 설치되는 `@img/sharp-*` 바이너리는 Apache-2.0, 그 안에 묶인 libvips(`@img/sharp-libvips-*`)는 LGPL-3.0-or-later다. 라이선스 전문은 설치본에 묶이는 `node_modules/sharp/LICENSE`와 각 `@img` 패키지에 있다. libvips는 동적 라이브러리로 앱 밖에 풀어 두므로 사용자가 바꿔 끼울 수 있다.
