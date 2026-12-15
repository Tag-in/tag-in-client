import trash from 'trash';

export async function moveToTrash(path: string): Promise<void> {
  await trash(path, { glob: false });
}
