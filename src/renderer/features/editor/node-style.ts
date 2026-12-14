import {
  FileArchive,
  FolderOutput,
  Copy,
  Eye,
  FolderInput,
  PencilLine,
  Split,
  SquareTerminal,
  Trash2,
  type LucideIcon,
} from 'lucide-react';

export const NODE_ICONS: Record<string, LucideIcon> = {
  watch: Eye,
  condition: Split,
  rename: PencilLine,
  move: FolderInput,
  copy: Copy,
  zip: FileArchive,
  unzip: FolderOutput,
  trash: Trash2,
  command: SquareTerminal,
};

export const PORT_LABELS: Record<string, string> = {
  out: '다음',
  true: '참',
  false: '거짓',
};
