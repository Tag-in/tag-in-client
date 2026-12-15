import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const PAGE_LIMIT = 50;

async function extract(path: string, limit: number): Promise<string> {
  const data = new Uint8Array(await readFile(path));
  const task = getDocument({ data, verbosity: 0 });
  const document = await task.promise;
  const pages = Math.min(document.numPages, PAGE_LIMIT);
  let text = '';

  for (let number = 1; number <= pages && text.length < limit; number += 1) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();

    for (const item of content.items) {
      if ('str' in item) {
        text += item.hasEOL ? `${item.str}\n` : `${item.str} `;
      }
    }
  }

  await task.destroy();

  return text.slice(0, limit);
}

const [path, limit] = process.argv.slice(2);

extract(path, Number(limit)).then(
  (text) => {
    process.stdout.write(text);
  },
  () => {
    process.exitCode = 1;
  },
);
