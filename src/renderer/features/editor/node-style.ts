import { Copy, Eye, FolderInput, PencilLine, Split, type LucideIcon } from 'lucide-react';

export const NODE_ICONS: Record<string, LucideIcon> = {
  watch: Eye,
  condition: Split,
  rename: PencilLine,
  move: FolderInput,
  copy: Copy,
};

export const PORT_LABELS: Record<string, string> = {
  out: '다음',
  true: '참',
  false: '거짓',
};
