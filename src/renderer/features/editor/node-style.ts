import {
  FileArchive,
  FolderOutput,
  Copy,
  Eye,
  FolderInput,
  MousePointerClick,
  PencilLine,
  Split,
  SquareTerminal,
  Trash2,
  type LucideIcon,
} from 'lucide-react';

export const NODE_ICONS: Record<string, LucideIcon> = {
  watch: Eye,
  manual: MousePointerClick,
  condition: Split,
  rename: PencilLine,
  move: FolderInput,
  copy: Copy,
  zip: FileArchive,
  unzip: FolderOutput,
  trash: Trash2,
  command: SquareTerminal,
};

export const NODE_DESCRIPTIONS: Record<string, string> = {
  manual: '파일을 끌어다 놓거나 골라서만 실행합니다',
  condition: '파일 속성에 따라 참과 거짓으로 나눕니다',
  rename: '변수로 새 파일 이름을 만듭니다',
  move: '다른 폴더로 옮깁니다',
  copy: '원본을 두고 다른 폴더에 복사합니다',
  zip: '파일 하나를 ZIP으로 만듭니다',
  unzip: 'ZIP을 새 폴더에 풉니다. 마지막 단계입니다',
  trash: '휴지통으로 보냅니다. 마지막 단계입니다',
  command: '등록한 프로그램을 실행합니다',
};

export const PORT_LABELS: Record<string, string> = {
  out: '다음',
  true: '참',
  false: '거짓',
};
