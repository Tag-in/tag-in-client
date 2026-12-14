const EXTENSIONS_BY_KIND: Record<string, string> = {
  이미지: 'jpg jpeg png gif webp bmp tif tiff heic heif svg avif',
  동영상: 'mp4 mov mkv avi wmv webm m4v flv',
  음악: 'mp3 wav flac aac m4a ogg wma aiff',
  문서: 'pdf doc docx xls xlsx ppt pptx txt md rtf csv hwp hwpx odt ods odp pages numbers key',
  압축파일: 'zip 7z rar tar gz bz2 xz',
};

const OTHER_KIND = '기타';

export const KINDS = [...Object.keys(EXTENSIONS_BY_KIND), OTHER_KIND];

export function kindOf(extension: string): string {
  const lowerExtension = extension.toLowerCase();

  for (const [kind, extensions] of Object.entries(EXTENSIONS_BY_KIND)) {
    if (extensions.split(' ').includes(lowerExtension)) {
      return kind;
    }
  }

  return OTHER_KIND;
}
