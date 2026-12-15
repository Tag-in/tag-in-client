import { opendir } from 'node:fs/promises';
import { codeOf } from './retry.ts';

const PERMISSION_CODES = ['EPERM', 'EACCES'];

const MAC_GUIDE =
  '시스템 설정 > 개인정보 보호 및 보안 > 파일 및 폴더에서 Tag-in의 접근을 허용한 뒤 앱을 다시 실행해 주세요.';
const WINDOWS_GUIDE =
  '폴더 권한과 Windows 보안 > 랜섬웨어 방지의 "제어된 폴더 액세스"를 확인한 뒤 앱을 다시 실행해 주세요.';

const CODE_MESSAGES: Record<string, string> = {
  ENOENT: '파일이나 폴더를 찾을 수 없습니다. 지우거나 옮기지 않았는지 확인해 주세요.',
  ENOTDIR: '폴더가 있어야 할 자리에 파일이 있습니다. 경로를 확인해 주세요.',
  EISDIR: '파일이 있어야 할 자리에 폴더가 있습니다. 경로를 확인해 주세요.',
  EEXIST: '같은 이름이 이미 있습니다. 이름을 바꾸거나 옮긴 뒤 다시 실행해 주세요.',
  ENOTEMPTY: '폴더가 비어 있지 않습니다. 내용을 확인해 주세요.',
  ENOSPC: '저장 공간이 부족합니다. 공간을 확보한 뒤 다시 실행해 주세요.',
  EROFS: '읽기 전용 위치라 파일을 바꿀 수 없습니다. 다른 폴더를 골라 주세요.',
  ENAMETOOLONG: '파일 이름이나 경로가 너무 깁니다. 이름을 줄여 주세요.',
  EBUSY: '다른 프로그램이 파일을 쓰고 있습니다. 닫은 뒤 다시 실행해 주세요.',
};

const JSON_POSITION = /\(line (\d+) column (\d+)\)/;

function explainSyntax(message: string): string {
  const position = JSON_POSITION.exec(message);

  if (position === null) {
    return `JSON 문법이 잘못됐습니다. (${message})`;
  }

  const [, line, column] = position;

  return `JSON 문법이 잘못됐습니다. ${line}번째 줄 ${column}번째 글자 근처를 확인해 주세요.`;
}

function isPermissionError(error: unknown): boolean {
  return PERMISSION_CODES.includes(codeOf(error));
}

export function accessGuide(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? WINDOWS_GUIDE : MAC_GUIDE;
}

export function explainFailure(error: Error, platform?: NodeJS.Platform): string {
  if (isPermissionError(error)) {
    return `접근 권한이 없습니다. ${accessGuide(platform)} (${error.message})`;
  }

  if (error instanceof SyntaxError && error.message.includes('JSON')) {
    return explainSyntax(error.message);
  }

  const code = codeOf(error);
  const explanation = CODE_MESSAGES[code];

  if (explanation === undefined) {
    return error.message;
  }

  const { path } = error as NodeJS.ErrnoException;

  const detail = path === undefined ? code : `${code}: ${path}`;

  return `${explanation} (${detail})`;
}

export async function isAccessDenied(folder: string): Promise<boolean> {
  try {
    const directory = await opendir(folder);

    await directory.close();

    return false;
  } catch (error) {
    return isPermissionError(error);
  }
}
