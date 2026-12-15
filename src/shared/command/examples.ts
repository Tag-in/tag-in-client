export interface CommandExample {
  name: string;
  arguments: string;
  extension: string;
}

export const COMMAND_EXAMPLES: readonly CommandExample[] = [
  { name: 'ffmpeg 형식 변환', arguments: '-i ${input} ${output}', extension: 'mp4' },
  {
    name: 'ffmpeg 영상 압축',
    arguments: '-i ${input} -c:v libx264 -crf 28 -preset medium -c:a aac -b:a 128k ${output}',
    extension: 'mp4',
  },
  {
    name: 'ffmpeg 앞 30초 자르기',
    arguments: '-ss 00:00:00 -i ${input} -t 00:00:30 -c copy ${output}',
    extension: 'mp4',
  },
  {
    name: 'ffmpeg 음원 추출',
    arguments: '-i ${input} -vn -c:a libmp3lame -q:a 2 ${output}',
    extension: 'mp3',
  },
];
