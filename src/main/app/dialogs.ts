import { BrowserWindow, dialog, type OpenDialogOptions } from 'electron';

export async function chooseFolder(title: string): Promise<string | undefined> {
  const options: OpenDialogOptions = { title, properties: ['openDirectory', 'createDirectory'] };
  const parent = BrowserWindow.getFocusedWindow();
  const opened = parent ? dialog.showOpenDialog(parent, options) : dialog.showOpenDialog(options);
  const { canceled, filePaths } = await opened;

  return canceled ? undefined : filePaths[0];
}

export async function confirmRemoval(name: string): Promise<boolean> {
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    message: `'${name}' 파이프라인을 삭제할까요?`,
    detail: '파이프라인 파일을 휴지통으로 옮깁니다. 처리한 파일은 바뀌지 않습니다.',
    buttons: ['취소', '휴지통으로 이동'],
    defaultId: 0,
    cancelId: 0,
  });

  return response === 1;
}
