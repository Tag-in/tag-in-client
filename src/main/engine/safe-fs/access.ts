import { opendir } from 'node:fs/promises';
import { codeOf } from './retry.ts';

const PERMISSION_CODES = ['EPERM', 'EACCES'];

const MAC_GUIDE =
  '시스템 설정 > 개인정보 보호 및 보안 > 파일 및 폴더에서 Tag-in의 접근을 허용한 뒤 앱을 다시 실행해 주세요.';
const WINDOWS_GUIDE =
  '폴더 권한과 Windows 보안 > 랜섬웨어 방지의 "제어된 폴더 액세스"를 확인한 뒤 앱을 다시 실행해 주세요.';

function isPermissionError(error: unknown): boolean {
  return PERMISSION_CODES.includes(codeOf(error));
}

export function accessGuide(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? WINDOWS_GUIDE : MAC_GUIDE;
}

export function explainFailure(error: Error, platform?: NodeJS.Platform): string {
  if (!isPermissionError(error)) {
    return error.message;
  }

  return `접근 권한이 없습니다. ${accessGuide(platform)} (${error.message})`;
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
